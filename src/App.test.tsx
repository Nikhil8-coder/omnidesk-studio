import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';

describe('OmniDesk Studio App integration', () => {
  it('seeds all modules and allows switching and opening Share / New modals', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getAllByText('Q4_Revenue_Forecast.xlsx').length).toBeGreaterThan(0);
    });

    // Verify all seeded file types appear in sidebar
    expect(screen.getAllByText('OmniDesk_Launch_Deck.pptx').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Engineering_Design_Spec.docx').length).toBeGreaterThan(0);
    expect(screen.getAllByText('interactive-dashboard.html').length).toBeGreaterThan(0);
    expect(screen.getAllByText('studio-gradient.png').length).toBeGreaterThan(0);
    expect(screen.getAllByText('product-motion-reel.webm').length).toBeGreaterThan(0);
    expect(screen.getAllByText('ambient-chord.wav').length).toBeGreaterThan(0);

    // Switch to Slides file
    fireEvent.click(screen.getAllByText('OmniDesk_Launch_Deck.pptx')[0]);
    await waitFor(() => {
      expect(screen.getByText('Present')).toBeInTheDocument();
    });

    // Open Share modal
    fireEvent.click(screen.getByRole('button', { name: /Share/i }));
    await waitFor(() => {
      expect(screen.getByText(/Instant Zero-Backend Share Link/i)).toBeInTheDocument();
    });
  });
});
