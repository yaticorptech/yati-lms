// the home page's own stylesheets, whatever its layout imports (so a stylesheet added there is never missing here)
import '../(home)/layout';
import { Shell, viewportOf } from '../../lib/shell';

// markup: markup/index.html with its own title and description (lib/variants.js)
export const viewport = viewportOf('ai-badge');

export default function Layout({ children }) {
  return <Shell name="ai-badge">{children}</Shell>;
}
