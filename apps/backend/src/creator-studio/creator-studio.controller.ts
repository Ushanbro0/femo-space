import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { CreatorStudioService } from './creator-studio.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('creator-studio')
export class CreatorStudioController {
  constructor(private readonly service: CreatorStudioService) {}

  @UseGuards(JwtAuthGuard)
  @Post(':type')
  create(@Req() req: any, @Param('type') type: string, @Body() body: any) {
    return this.service.create(req.user.userId, type, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('mine')
  mine(@Req() req: any) { return this.service.mine(req.user.userId); }

  @Get('entity/:id')
  entity(@Param('id') id: string) { return this.service.findOne(id); }

  @UseGuards(JwtAuthGuard)
  @Patch('entity/:id')
  update(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    return this.service.update(req.user.userId, id, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('entity/:id/join')
  join(@Req() req: any, @Param('id') id: string) { return this.service.join(req.user.userId, id); }

  @UseGuards(JwtAuthGuard)
  @Delete('entity/:id/membership')
  leave(@Req() req: any, @Param('id') id: string) { return this.service.leave(req.user.userId, id); }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('admin/entities')
  adminList(@Query('type') type?: string) { return this.service.adminList(type); }
}
