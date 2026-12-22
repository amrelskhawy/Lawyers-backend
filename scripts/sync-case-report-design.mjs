import { copyFileSync } from 'node:fs';

// Each app deploys independently; keep its local assets identical to the preview's sources.
const previewStyles = new URL('../../frontend/src/app/layout-dashbord/client-cases/case-report-template/case-report-template.scss', import.meta.url);
const previewArtwork = new URL('../../frontend/public/assets/dashboard-v2/letterhead/meeting-summary.jpg', import.meta.url);
const reportViews = new URL('../src/views/cases/', import.meta.url);

copyFileSync(previewStyles, new URL('case-report.css', reportViews));
copyFileSync(previewArtwork, new URL('meeting-summary.jpg', reportViews));

copyFileSync(new URL('../../frontend/public/assets/dashboard-v2/letterhead/case-cover.jpg', import.meta.url),
  new URL('../src/views/shared/report-cover.jpg', import.meta.url));

copyFileSync(new URL("../../frontend/public/assets/dashboard-v2/letterhead/client-information.jpg", import.meta.url), new URL("client-information.jpg", reportViews));
