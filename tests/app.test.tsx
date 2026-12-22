import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

beforeAll(() => {
  // Stub URL.createObjectURL / revokeObjectURL and canvas context for jsdom
  if (!URL.createObjectURL) {
    URL.createObjectURL = vi.fn(() => 'blob:mock-demo-audio');
  }
  if (!URL.revokeObjectURL) {
    URL.revokeObjectURL = vi.fn();
  }
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
  })) as unknown as typeof HTMLCanvasElement.prototype.getContext;
});

describe('Subtitle Workbench App integration', () => {
  it('boots with interactive demo cues, runs Auto-Fix All, and aligns built-in bilingual ZH track', () => {
    render(<App />);

    expect(screen.getByText('Subtitle Workbench')).toBeInTheDocument();
    expect(screen.getByText('7 cues')).toBeInTheDocument();

    // Auto-fix all QA issues via inspector button
    const autoFixBtn = screen.getByRole('button', { name: /Auto-Fix All Issues/i });
    fireEvent.click(autoFixBtn);
    expect(screen.getByText(/Auto-repaired/i)).toBeInTheDocument();

    // Switch to Bilingual tab and align built-in ZH track
    fireEvent.click(screen.getByRole('button', { name: /^Bilingual$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Align Built-in Chinese \(ZH\) Demo Track/i }));
    expect(screen.getByText(/Aligned 7\/7 cues/i)).toBeInTheDocument();
  });
});
