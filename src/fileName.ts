// Some mail programs leave out the name of a file. Its type says enough to give it one.
const names:Record<string,string>={
  'text/calendar':'invite.ics','application/ics':'invite.ics','message/rfc822':'mail.eml','application/pdf':'document.pdf','text/plain':'text.txt','text/html':'page.html',
  'image/jpeg':'picture.jpg','image/png':'picture.png','image/gif':'picture.gif','image/webp':'picture.webp','image/heic':'picture.heic','application/zip':'files.zip',
}
export const fileName=(file:{filename?:string|null,mimeType?:string})=>file.filename||names[(file.mimeType||'').toLowerCase()]
