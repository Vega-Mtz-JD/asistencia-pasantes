/** La letra que trae pdfmake. El paquete de tipos no la incluye. */
declare module "pdfmake/fonts/Roboto" {
  const fonts: { Roboto: { normal: string; bold: string; italics: string; bolditalics: string } };
  export default fonts;
}
