import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Teach tailwind-merge the custom font sizes from app.css (text-caption, text-micro); without
// this it reads them as colours and drops them when merged with a text colour class.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['caption', 'micro'] } },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
