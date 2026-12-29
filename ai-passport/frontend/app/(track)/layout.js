import '../../src/style.css';
import '../../src/checkout.css';
import '../../src/track.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/track.html
export const viewport = viewportOf('track');

export default function Layout({ children }) {
  return <Shell name="track">{children}</Shell>;
}
