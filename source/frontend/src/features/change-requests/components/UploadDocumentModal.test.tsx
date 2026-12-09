import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { DOCUMENT_TYPE_LABELS } from '../constants/changeRequestLabels';
import { UploadDocumentModal } from './UploadDocumentModal';

it('offers supporting document types but reserves approval decisions for final approval', () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UploadDocumentModal requestId="r1" onClose={() => {}} />
    </QueryClientProvider>,
  );
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Loại hồ sơ' }));
  for (const [value, label] of Object.entries(DOCUMENT_TYPE_LABELS)) {
    if (value === 'APPROVAL_DECISION') {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    } else {
      expect(
        screen.getByText(label, {
          selector: '.ant-select-item-option-content',
        }),
      ).toBeInTheDocument();
    }
  }
});
