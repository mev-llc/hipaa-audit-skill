export const theme = { get: () => localStorage.getItem('theme') ?? 'light', set: (name: 'light' | 'dark') => localStorage.setItem('theme', name) };
