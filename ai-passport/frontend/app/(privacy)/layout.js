import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/legal.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/privacy.html
export const viewport = viewportOf('privacy');

export default function Layout({ children }) {
  return <Shell name="privacy">{children}</Shell>;
}
