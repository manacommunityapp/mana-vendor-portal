import { useCallback, useEffect, useState } from 'react';
import { createWorkforceApi } from '@manacommunityapp/api-sdk';
import { Button, WorkforceSummaryView } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const wf = createWorkforceApi(api);

export default function WorkforcePage() {
  const [state, setState] = useState<Awaited<ReturnType<typeof wf.getOrgSnapshot>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadWorkforce = useCallback(() => {
    setLoading(true);
    setError('');
    wf.getOrgSnapshot()
      .then(setState)
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load vendor workforce.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadWorkforce();
  }, [loadWorkforce]);

  return (
    <WorkforceSummaryView
      title="Workforce & Staff"
      description="Manage store staff, delivery executives, and operational assignments."
      organizationName={state?.org?.organizationName}
      totalEmployees={state?.dashboard?.totalEmployees}
      activeEmployees={state?.dashboard?.activeEmployees}
      presentToday={state?.dashboard?.presentToday}
      pendingLeaves={state?.dashboard?.pendingLeaveRequests}
      employees={state?.employees ?? []}
      assignments={state?.assignments ?? []}
      loading={loading}
      error={error}
      actions={
        <Button variant="outline" className="min-h-[44px]" disabled={loading} onClick={loadWorkforce}>
          Refresh
        </Button>
      }
    />
  );
}
