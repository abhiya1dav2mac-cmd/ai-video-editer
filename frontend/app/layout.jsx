import './studio.css';

export const metadata = {
  title: 'HypeCut Studio',
  description: 'AI assisted video editing studio'
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
