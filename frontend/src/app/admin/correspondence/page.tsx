import { getAdminSession } from '@/app/actions';
import CorrespondenceClient from './CorrespondenceClient';

export default async function Page() {
  const s = await getAdminSession();
  return (
    <CorrespondenceClient
      adminRole={s?.role || ''}
      adminName={s?.fullName || ''}
    />
  );
}
