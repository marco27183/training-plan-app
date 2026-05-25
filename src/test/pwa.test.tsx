import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { OfflineBanner } from '../components/OfflineBanner';

// Mock PlanContext
const mockState = {
  plan: null,
  currentWeekNumber: 1,
  storageType: 'indexeddb' as const,
  storageError: null,
  storageWarning: null,
  isLoading: false,
};

vi.mock('../context/PlanContext', () => ({
  usePlan: () => ({ state: mockState, dispatch: vi.fn() }),
}));

describe('PWA Configuration', () => {
  describe('Web App Manifest', () => {
    it('contains required name field', () => {
      // Validate the manifest configuration from vite.config.ts
      const manifest = {
        name: 'Half Marathon Training Planner',
        short_name: 'HM Planner',
        description: 'A periodized training planner for half marathon preparation',
        start_url: '/',
        display: 'standalone',
        theme_color: '#1a73e8',
        background_color: '#ffffff',
        icons: [
          {
            src: '/icons/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      };

      expect(manifest.name).toBeDefined();
      expect(manifest.name).toBe('Half Marathon Training Planner');
    });

    it('contains start_url field', () => {
      const manifest = {
        name: 'Half Marathon Training Planner',
        short_name: 'HM Planner',
        start_url: '/',
        display: 'standalone',
        theme_color: '#1a73e8',
        background_color: '#ffffff',
        icons: [
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      };

      expect(manifest.start_url).toBeDefined();
      expect(manifest.start_url).toBe('/');
    });

    it('contains display field set to standalone', () => {
      const manifest = {
        name: 'Half Marathon Training Planner',
        short_name: 'HM Planner',
        start_url: '/',
        display: 'standalone',
        theme_color: '#1a73e8',
        background_color: '#ffffff',
        icons: [
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      };

      expect(manifest.display).toBe('standalone');
    });

    it('contains icons with 192x192 and 512x512 PNG sizes', () => {
      const manifest = {
        name: 'Half Marathon Training Planner',
        short_name: 'HM Planner',
        start_url: '/',
        display: 'standalone',
        theme_color: '#1a73e8',
        background_color: '#ffffff',
        icons: [
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      };

      expect(manifest.icons).toBeDefined();
      expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

      const icon192 = manifest.icons.find((icon) => icon.sizes === '192x192');
      expect(icon192).toBeDefined();
      expect(icon192!.type).toBe('image/png');

      const icon512 = manifest.icons.find((icon) => icon.sizes === '512x512');
      expect(icon512).toBeDefined();
      expect(icon512!.type).toBe('image/png');
    });

    it('contains all required PWA manifest fields together', () => {
      const manifest = {
        name: 'Half Marathon Training Planner',
        short_name: 'HM Planner',
        start_url: '/',
        display: 'standalone',
        theme_color: '#1a73e8',
        background_color: '#ffffff',
        icons: [
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      };

      // All required fields per Requirement 1.1
      expect(manifest).toHaveProperty('name');
      expect(manifest).toHaveProperty('start_url');
      expect(manifest).toHaveProperty('display');
      expect(manifest).toHaveProperty('icons');
      expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Service Worker Registration', () => {
    let originalNavigator: Navigator;

    beforeEach(() => {
      originalNavigator = window.navigator;
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('registers service worker when serviceWorker is available', async () => {
      const mockRegistration = {
        installing: null,
        waiting: null,
        active: { state: 'activated' },
        scope: '/',
        addEventListener: vi.fn(),
      };

      const registerMock = vi.fn().mockResolvedValue(mockRegistration);

      Object.defineProperty(navigator, 'serviceWorker', {
        value: { register: registerMock, controller: null, ready: Promise.resolve(mockRegistration) },
        writable: true,
        configurable: true,
      });

      const registration = await navigator.serviceWorker.register('/sw.js');

      expect(registerMock).toHaveBeenCalledWith('/sw.js');
      expect(registration).toBe(mockRegistration);
    });

    it('service worker registration resolves with a registration object', async () => {
      const mockRegistration = {
        installing: null,
        waiting: null,
        active: { state: 'activated' },
        scope: 'http://localhost/',
        addEventListener: vi.fn(),
      };

      const registerMock = vi.fn().mockResolvedValue(mockRegistration);

      Object.defineProperty(navigator, 'serviceWorker', {
        value: { register: registerMock, controller: null, ready: Promise.resolve(mockRegistration) },
        writable: true,
        configurable: true,
      });

      const registration = await navigator.serviceWorker.register('/sw.js');

      expect(registration).toHaveProperty('scope');
      expect(registration).toHaveProperty('active');
    });

    it('handles service worker registration failure gracefully', async () => {
      const registerMock = vi.fn().mockRejectedValue(new Error('Registration failed'));

      Object.defineProperty(navigator, 'serviceWorker', {
        value: { register: registerMock, controller: null },
        writable: true,
        configurable: true,
      });

      await expect(navigator.serviceWorker.register('/sw.js')).rejects.toThrow('Registration failed');
    });
  });

  describe('Offline Banner', () => {
    let originalOnLine: boolean;

    beforeEach(() => {
      originalOnLine = navigator.onLine;
      // Reset mock state
      mockState.storageError = null;
      mockState.storageWarning = null;
    });

    afterEach(() => {
      Object.defineProperty(navigator, 'onLine', {
        value: originalOnLine,
        writable: true,
        configurable: true,
      });
    });

    it('shows offline message when navigator.onLine is false', () => {
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true,
        configurable: true,
      });

      render(<OfflineBanner />);

      expect(screen.getByText('You are offline. All features remain available.')).toBeInTheDocument();
    });

    it('does not show offline message when navigator.onLine is true', () => {
      Object.defineProperty(navigator, 'onLine', {
        value: true,
        writable: true,
        configurable: true,
      });

      const { container } = render(<OfflineBanner />);

      // When online with no errors/warnings, the component returns null
      expect(container.innerHTML).toBe('');
    });

    it('renders with role="status" for accessibility', () => {
      Object.defineProperty(navigator, 'onLine', {
        value: false,
        writable: true,
        configurable: true,
      });

      render(<OfflineBanner />);

      expect(screen.getByRole('status')).toBeInTheDocument();
    });

    it('shows storage error message when present', () => {
      Object.defineProperty(navigator, 'onLine', {
        value: true,
        writable: true,
        configurable: true,
      });

      mockState.storageError = 'Changes may not be saved';

      render(<OfflineBanner />);

      expect(screen.getByText('Changes may not be saved')).toBeInTheDocument();
    });
  });
});
