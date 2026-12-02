import { Alert, Flex } from 'antd';
import { useSearchParams } from 'react-router';
import { useMe } from '../../../shared/auth/useMe';
import { CreateRequestPanel } from '../components/CreateRequestPanel';
import { DATA_TYPES } from '../requestTypes';
import { readPrefill } from '../utils/prefill';
import { ROUTES } from '../../../routes';
import { BackLink, PageHeader } from '../../../shared/design-system';

// MH-39: a data request; the target arrives chosen when the user came from "Tạo đề xuất" on another screen.
export function ChangeRequestFormPage() {
  const [params] = useSearchParams();
  const { data: me } = useMe();
  return (
    <Flex vertical gap="middle">
      <BackLink to={ROUTES.changeRequests} preferHistory>
        Quay lại
      </BackLink>
      <PageHeader title="Tạo đề xuất thay đổi" />
      <Alert
        type="info"
        showIcon
        title="Bước 1: Tạo bản nháp và chọn đối tượng → Bước 2: Soạn nội dung chi tiết, đính kèm hồ sơ và gửi duyệt."
      />
      <CreateRequestPanel
        types={DATA_TYPES}
        defaults={readPrefill(params, me)}
      />
    </Flex>
  );
}
