import WorkspaceApp from '../components/WorkspaceApp';
import { authConfigured } from '../lib/auth';
export const dynamic = 'force-dynamic';
export default function Page() { return <WorkspaceApp authConfigured={authConfigured} />; }
