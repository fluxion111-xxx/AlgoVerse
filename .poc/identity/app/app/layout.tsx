import type { Metadata } from 'next';
import './style.css';
export const metadata: Metadata = { title: 'AlgoVerse · 身份验证' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
