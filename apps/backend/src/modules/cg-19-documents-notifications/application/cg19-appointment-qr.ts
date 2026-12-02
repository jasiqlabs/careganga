import {businessQr} from "../../../core/infrastructure/business-qr";
/** Appointment QR remains restricted to the original opaque 28-character status token. */
export function opaqueAppointmentQr(token:string):boolean[][]{
 if(!/^CGV-[A-F0-9]{24}$/.test(token))
  throw Error("Invalid opaque QR format");
 return businessQr(token);
}
export function foundationWebsiteQr():boolean[][]{return businessQr("https://www.careganga.com");}
