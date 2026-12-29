import '../../src/sheru.css';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/sheru-bhai.html — the Sheru Bhai Club card maker (visitors from the Sheru Bhai website land here)
export const viewport = viewportOf('sheru-bhai');

export default function Layout({ children }) {
  return <Shell name="sheru-bhai">{children}</Shell>;
}
