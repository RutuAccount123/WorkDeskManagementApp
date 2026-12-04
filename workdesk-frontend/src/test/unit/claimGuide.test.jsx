import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ClaimGuide from '@/features/policies/ClaimGuide.jsx';

const policy = (extra = {}) => ({ id: 1, policyName: 'Fire Insurance', claimSteps: [], claimDocuments: [], claimFiles: [], ...extra });

describe('ClaimGuide: claim documents (PDF)', () => {
  it('lets an admin upload PDFs even when the policy has no steps yet (window opens in the edit form)', () => {
    render(<ClaimGuide policy={policy()} onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.getByLabelText(/Claim steps/)).toBeInTheDocument();
    expect(screen.getByText('Claim documents (PDF)')).toBeInTheDocument();
    expect(screen.getByText('+ Upload PDF')).toBeInTheDocument();
  });

  it('shows the uploaded PDFs to employees, without upload or remove', () => {
    render(<ClaimGuide readOnly policy={policy({ claimFiles: [{ id: 7, fileName: 'claim-form.pdf', sizeBytes: 2048 }] })}
      onClose={vi.fn()} onChanged={vi.fn()} loadFile={vi.fn()} />);
    expect(screen.getByText(/claim-form\.pdf/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument();
    expect(screen.queryByText('+ Upload PDF')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
  });

  it('shows nothing to employees when no PDF was uploaded', () => {
    render(<ClaimGuide readOnly policy={policy()} onClose={vi.fn()} onChanged={vi.fn()} />);
    expect(screen.queryByText('Claim documents (PDF)')).not.toBeInTheDocument();
  });
});
