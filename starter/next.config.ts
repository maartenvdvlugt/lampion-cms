import { withLampion } from '@lampion-cms/next/config';

// The same address as in project.ts.
const admin = process.env.NODE_ENV === 'development' ? 'http://localhost:5174' : 'https://my-project.web.app';

export default withLampion({ admin });
