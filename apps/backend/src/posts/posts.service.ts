import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Post, PostDocument } from './schemas/post.schema';
import { Comment, CommentDocument } from './schemas/comment.schema';
import { Reaction, ReactionDocument } from './schemas/reaction.schema';
import { CreatePostDto } from './dto/create-post.dto';
import { UsersService } from '../users/users.service';
import { Follows, FollowsDocument } from '../follows/schemas/follows.schema';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class PostsService {
    constructor(
        @InjectModel(Post.name) private postModel: Model<PostDocument>,
        @InjectModel(Comment.name) private commentModel: Model<CommentDocument>,
        @InjectModel(Reaction.name) private reactionModel: Model<ReactionDocument>,
        @InjectModel(Follows.name) private followsModel: Model<FollowsDocument>,
        private usersService: UsersService,
        private notificationsService: NotificationsService,
    ) { }

    async create(userId: string, createPostDto: CreatePostDto): Promise<PostDocument> {
        if (createPostDto.ownerType === 'user' && createPostDto.ownerId.toString() !== userId.toString()) {
            throw new ForbiddenException('Cannot post as another user');
        }
        if (!Types.ObjectId.isValid(userId)) throw new ForbiddenException('Invalid user');
        const user = await this.usersService.findById(userId);
        if (!user) throw new NotFoundException('User not found');
        const safetyLevel = this.analyzeContent(createPostDto);
        if (user.isUnder18 && safetyLevel === 'restricted') {
            throw new ForbiddenException('This content is not allowed for your age');
        }
        const createdPost = new this.postModel({
            ...createPostDto,
            ownerId: new Types.ObjectId(userId),
            contentSafetyLevel: safetyLevel,
        });
        const savedPost = await createdPost.save();
        if (savedPost.visibility === 'public' || !savedPost.visibility) {
            const followers = await this.followsModel.find({ followingId: new Types.ObjectId(userId) }).select('followerId').lean().exec();
            const senderName = [user.profile?.firstName, user.profile?.lastName].filter(Boolean).join(' ') || user.username || 'Someone';
            const contentType = savedPost.type === 'reel' ? 'reel' : savedPost.type === 'video' ? 'video' : 'post';
            await this.notificationsService.createMany(followers.map(item => ({
                userId: item.followerId.toString(), type: 'new_content', category: 'content',
                title: 'New ' + contentType, message: `${senderName} shared a new ${contentType}.`,
                senderId: userId, senderName, senderUsername: user.username,
                senderAvatarUrl: user.profile?.avatarUrl,
                entityType: contentType, entityId: savedPost._id.toString(), priority: 'low' as const,
            })));
            const mentions = Array.isArray((createPostDto as any).mentions) ? (createPostDto as any).mentions : [];
            const mentionedIds = mentions.map((mention: any) => typeof mention === 'string' ? mention : mention?.userId || mention?._id).filter((id: any) => id && Types.ObjectId.isValid(String(id)) && String(id) !== userId);
            if (mentionedIds.length) await this.notificationsService.createMany([...new Set(mentionedIds)].map((id: string) => ({
                userId: id, type: 'mention', category: 'social', title: 'You were mentioned',
                message: `${senderName} mentioned you in a post.`, senderId: userId, senderName, senderUsername: user.username,
                senderAvatarUrl: user.profile?.avatarUrl || user.avatarUrl, entityType: contentType, entityId: savedPost._id.toString(),
            })));
        }
        return savedPost;
    }

    private analyzeContent(dto: CreatePostDto): 'safe' | 'restricted' {
        const contentStr = (dto.content || '').toLowerCase() + (dto.hashtags || []).join(' ').toLowerCase();
        const restrictedKeywords = ['adult', 'nsfw', 'porn', 'sexy', 'violence', 'blood', 'gamble'];
        return restrictedKeywords.some(keyword => contentStr.includes(keyword)) ? 'restricted' : 'safe';
    }

    async findAll(query: any = {}): Promise<PostDocument[]> {
        return this.postModel.find(query).sort({ createdAt: -1 }).limit(20).exec();
    }

    async findById(id: string, requesterId?: string): Promise<PostDocument> {
        const post = await this.postModel.findById(id).exec();
        if (!post) throw new NotFoundException('Post not found');
        if (requesterId && post.contentSafetyLevel === 'restricted') {
            const user = await this.usersService.findById(requesterId);
            if (user?.isUnder18) throw new NotFoundException('Post not found');
        }
        return post;
    }

    async delete(userId: string, id: string): Promise<any> {
        const post = await this.findById(id);
        if (post.ownerId.toString() !== userId) throw new ForbiddenException('Not authorized to delete this post');
        return this.postModel.findByIdAndDelete(id).exec();
    }

    async react(userId: string, postId: string, type: string) {
        const targetPost = await this.postModel.findById(postId).select('ownerId type').exec();
        const existing = await this.reactionModel.findOne({ postId: new Types.ObjectId(postId), userId: new Types.ObjectId(userId) });
        if (existing) {
            if (existing.type === type) {
                await existing.deleteOne();
                await this.updatePostStats(postId, 'likes', -1);
                return { removed: true };
            }
            existing.type = type;
            await existing.save();
            return { updated: true, type };
        }
        const reaction = new this.reactionModel({ postId, userId, type });
        await reaction.save();
        await this.updatePostStats(postId, 'likes', 1);
        return { added: true, type };
    }

    async getComments(postId: string) {
        return this.commentModel.find({ postId: new Types.ObjectId(postId), status: 'published' })
            .sort({ createdAt: 1 })
            .populate({ path: 'userId', select: 'username profile femoId', model: 'User' }).exec();
    }

    async addComment(userId: string, postId: string, content: string, parentId?: string) {
        const targetPost = await this.postModel.findById(postId).select('ownerId type').exec();
        const comment = new this.commentModel({
            postId: new Types.ObjectId(postId), userId: new Types.ObjectId(userId), content,
            parentId: parentId ? new Types.ObjectId(parentId) : undefined,
        });
        const savedComment = await comment.save();
        await this.updatePostStats(postId, 'comments', 1);
        return savedComment;
    }

    async savePost(userId: string, postId: string) {
        const userObjectId = new Types.ObjectId(userId);
        const post = await this.postModel.findById(postId).select('_id savedBy').exec();
        if (!post) throw new NotFoundException('Post not found');
        const alreadySaved = (post.savedBy || []).some(id => id.toString() === userId);
        if (alreadySaved) {
            await this.postModel.updateOne({ _id: post._id }, { $pull: { savedBy: userObjectId }, $inc: { 'stats.saves': -1 } });
            return { success: true, saved: false };
        }
        await this.postModel.updateOne({ _id: post._id, savedBy: { $ne: userObjectId } }, { $addToSet: { savedBy: userObjectId }, $inc: { 'stats.saves': 1 } });
        return { success: true, saved: true };
    }

    async getSavedPosts(userId: string, page = 1, limit = 10) {
        const user = await this.usersService.findById(userId);
        const filter: any = { savedBy: new Types.ObjectId(userId), status: 'published' };
        if (user?.isUnder18) filter.contentSafetyLevel = 'safe';
        const posts = await this.postModel.find(filter).sort({ updatedAt: -1 })
            .skip((page - 1) * limit).limit(Math.min(limit, 30))
            .populate({ path: 'ownerId', select: 'profile username roles isVip isCreatorCertified verified', model: 'User' }).exec();
        return this.attachViewerState(posts, userId);
    }

    private async attachViewerState(posts: any[], userId: string) {
        if (!posts.length) return posts;
        const ids = posts.map(post => post._id);
        const [reactions, saved] = await Promise.all([
            this.reactionModel.find({ postId: { $in: ids }, userId: new Types.ObjectId(userId) }).select('postId type').lean().exec(),
            this.postModel.find({ _id: { $in: ids }, savedBy: new Types.ObjectId(userId) }).select('_id').lean().exec(),
        ]);
        const reactionMap = new Map(reactions.map(item => [item.postId.toString(), item.type]));
        const savedSet = new Set(saved.map(item => item._id.toString()));
        return posts.map(post => {
            const value = typeof post.toObject === 'function' ? post.toObject() : post;
            value.viewerReaction = reactionMap.get(value._id.toString()) || null;
            value.isSaved = savedSet.has(value._id.toString());
            return value;
        });
    }

    async sharePost(postId: string) {
        const result = await this.postModel.findByIdAndUpdate(postId, { $inc: { 'stats.shares': 1 } }, { new: true }).select('_id stats').exec();
        if (!result) throw new NotFoundException('Post not found');
        return { success: true, shares: result.stats?.shares || 0 };
    }

    async reportPost(userId: string, postId: string, reason: string) {
        return { success: true, message: 'Report received' };
    }

    async getFeed(requesterId: string, page = 1, limit = 10, mode: 'foryou' | 'following' | 'trending' = 'foryou') {
        const validViewerId = Types.ObjectId.isValid(requesterId);
        const user = validViewerId ? await this.usersService.findById(requesterId) : null;
        const filter: any = { visibility: 'public', status: 'published' };
        if (user?.isUnder18) filter.contentSafetyLevel = 'safe';
        if (mode === 'following') {
            if (!validViewerId) throw new ForbiddenException('A valid signed-in user is required for the following feed');
            const viewerObjectId = new Types.ObjectId(requesterId);
            const edges = await this.followsModel.find({ followerId: viewerObjectId }).select('followingId').lean().exec();
            const followingIds = edges.map(edge => edge.followingId);
            filter.ownerId = { $in: [...followingIds, viewerObjectId] };
        }
        const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 30);
        let query = this.postModel.find(filter);
        query = mode === 'trending'
            ? query.sort({ 'stats.likes': -1, 'stats.comments': -1, 'stats.shares': -1, createdAt: -1 })
            : query.sort({ createdAt: -1 });
        const posts = await query.skip((Math.max(page, 1) - 1) * safeLimit).limit(safeLimit)
            .populate({ path: 'ownerId', select: 'profile username roles isVip isCreatorCertified verified', model: 'User' }).exec();
        return validViewerId ? this.attachViewerState(posts, requesterId) : posts;
    }

    async getPostsByUserId(ownerUserId: string, requesterId?: string) {
        if (!Types.ObjectId.isValid(ownerUserId)) throw new NotFoundException('Profile not found');
        let isMinorQuery = false;
        if (requesterId && Types.ObjectId.isValid(requesterId)) {
            const requester = await this.usersService.findById(requesterId);
            isMinorQuery = requester?.isUnder18 || false;
        }
        const filter: any = { ownerId: new Types.ObjectId(ownerUserId), status: 'published' };
        if (isMinorQuery) filter.contentSafetyLevel = 'safe';
        return this.postModel.find(filter).sort({ createdAt: -1 })
            .populate({ path: 'ownerId', select: 'profile username roles isVip isCreatorCertified verified', model: 'User' }).exec();
    }

    async getPostCount(userId: string): Promise<number> {
        if (!Types.ObjectId.isValid(userId)) return 0;
        return this.postModel.countDocuments({ ownerId: new Types.ObjectId(userId), status: 'published' }).exec();
    }

    async voteOnPoll(userId: string, postId: string, optionIndex: number): Promise<PostDocument> {
        const post = await this.findById(postId);
        if (post.type !== 'poll' || !post.pollOptions || post.pollOptions.length === 0) throw new ForbiddenException('This post is not a poll');
        if (optionIndex < 0 || optionIndex >= post.pollOptions.length) throw new ForbiddenException('Invalid poll option');
        const userIdObj = new Types.ObjectId(userId);
        for (let i = 0; i < post.pollOptions.length; i++) {
            const option = post.pollOptions[i];
            const voterIndex = option.voterIds.findIndex(id => id.toString() === userId);
            if (voterIndex !== -1) {
                option.voterIds.splice(voterIndex, 1);
                option.votes = Math.max(0, option.votes - 1);
            }
        }
        post.pollOptions[optionIndex].votes += 1;
        post.pollOptions[optionIndex].voterIds.push(userIdObj);
        return post.save();
    }

    private async updatePostStats(postId: string, field: string, increment: number) {
        await this.postModel.findByIdAndUpdate(postId, { $inc: { [`stats.${field}`]: increment } });
    }
}
