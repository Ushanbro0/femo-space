import React from 'react';
import { UnavailableData } from '../components/UnavailableData';
import { ContactSupportInbox } from '../components/ContactSupportInbox';

export const ComplaintsEscalation: React.FC = () => (
  <div className="space-y-8">
    <UnavailableData title="Complaints" detail="A protected complaints collection and review API are not present in the production backend yet." />
    <ContactSupportInbox />
  </div>
);
