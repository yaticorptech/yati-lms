import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/admin.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/yatiadmin.html
export const viewport = viewportOf('yatiadmin');

export default function Layout({ children }) {
  return <Shell name="yatiadmin">{children}</Shell>;
}
