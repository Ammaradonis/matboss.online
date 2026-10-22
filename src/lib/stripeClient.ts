import { loadStripe } from '@stripe/stripe-js';
import type { Appearance } from '@stripe/stripe-js';

// Loaded once and shared by the pricing checkout and the shared payment link
// page, so the wallet/payment-element bundle is never requested twice.
export const stripePromise = loadStripe(import.meta.env.VITE_PUBLISHABLE_KEY);

export const stripeAppearance: Appearance = {
  theme: 'night',
  variables: {
    colorPrimary: '#2563eb',
    colorBackground: '#1a1a1a',
    colorText: '#ffffff',
    colorTextSecondary: '#9ca3af',
    colorTextPlaceholder: '#4b5563',
    colorDanger: '#f87171',
    fontFamily: '"Inter", system-ui, sans-serif',
    borderRadius: '12px',
    spacingUnit: '4px',
    fontSizeBase: '14px',
  },
  rules: {
    '.Input': {
      backgroundColor: '#1a1a1a',
      border: '1px solid rgba(255,255,255,0.1)',
      boxShadow: 'none',
      padding: '12px 16px',
    },
    '.Input:focus': {
      border: '1px solid #2563eb',
      boxShadow: '0 0 0 2px rgba(37,99,235,0.15)',
    },
    '.Label': {
      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
      fontSize: '10px',
      textTransform: 'uppercase',
      letterSpacing: '0.1em',
      color: '#6b7280',
    },
    '.Tab': {
      backgroundColor: '#111111',
      border: '1px solid rgba(255,255,255,0.05)',
      color: '#9ca3af',
    },
    '.Tab--selected': {
      backgroundColor: '#1a1a1a',
      border: '1px solid #2563eb',
      color: '#ffffff',
    },
    '.Tab:hover': {
      backgroundColor: '#1a1a1a',
      color: '#ffffff',
    },
  },
};
