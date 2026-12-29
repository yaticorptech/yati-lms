import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/legal.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/terms.html
export const viewport = viewportOf('terms');

export default function Layout({ children }) {
  return <Shell name="terms">{children}</Shell>;
}
