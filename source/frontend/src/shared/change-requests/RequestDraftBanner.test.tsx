import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { RequestDraftBanner } from './RequestDraftBanner';

describe('RequestDraftBanner', () => {
  it('renders nothing for a version or revision that is not a working copy', () => {
    const { container } = render(<RequestDraftBanner request={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('stays hidden for request working copies to avoid banner clutter', () => {
    const { container } = render(
      <MemoryRouter>
        <RequestDraftBanner
          request={{ id: 'r1', requestCode: 'DX-2026-0007', status: 'DRAFT' }}
        />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
