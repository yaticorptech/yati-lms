import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/legal.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/data-privacy.html
export const viewport = viewportOf('data-privacy');

export default function Layout({ children }) {
  return <Shell name="data-privacy">{children}</Shell>;
}
