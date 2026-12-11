import { getAdminSession } from '@/app/actions';
import BoardManagementClient from './BoardManagementClient';

export default async function BoardManagementPage() {
  const session = await getAdminSession();
  return <BoardManagementClient adminRole={session?.role || ''} chapterCode={session?.stateBase || ''} />;
}
