/* Sheru Bhai Club Cards → Google Drive.
   The server (CLUB_DRIVE_URL in backend/.env) posts each finished card here; this saves it in the folder below as
   "SBC 2026 0001 - NAME (order).jpg", in place of any earlier copy of that member's card.

   Setup, once, signed in to the Google account that owns the folder:
   1. Open https://script.google.com → New project → paste this whole file over the sample code.
   2. Deploy → New deployment → type "Web app" → Execute as: Me · Who has access: Anyone → Deploy, and allow access.
   3. Copy the web app address (it ends in /exec) into CLUB_DRIVE_URL, and KEY below into CLUB_DRIVE_KEY.
   After changing this file: Deploy → Manage deployments → edit → Version: New version (the address stays the same). */
const FOLDER_ID = '1APmVF3l4zn2ZaUDu-MCaWJmNfFrGbFYG'; // from the folder's link: drive.google.com/drive/folders/<this part>
const KEY = 'PASTE_CLUB_DRIVE_KEY'; // the same value as CLUB_DRIVE_KEY in backend/.env; keep it private

function doPost(e) {
  let out;
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.key !== KEY) throw new Error('forbidden');
    const memberId = String(d.memberId || '');
    if (!/^SBC \d{4} \d{4,}$/.test(memberId)) throw new Error('bad member id');
    const clean = (v) => String(v || '').replace(/[\\/:*?"<>|']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    const folder = DriveApp.getFolderById(FOLDER_ID);
    // an edited card replaces the earlier one
    const old = folder.searchFiles("title contains '" + memberId + "' and trashed = false");
    while (old.hasNext()) {
      const f = old.next();
      if (f.getName().indexOf(memberId + ' - ') === 0) f.setTrashed(true);
    }
    const name = memberId + ' - ' + clean(d.name).toUpperCase() + (d.orderId ? ' (' + clean(d.orderId) + ')' : '') + '.jpg';
    const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(d.image), 'image/jpeg', name));
    out = { ok: true, id: file.getId(), url: file.getUrl() };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
