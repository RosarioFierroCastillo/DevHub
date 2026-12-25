import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F2-18C': [
    ['Junta fotos de recibos, tareas o credenciales en un PDF, que es lo que suelen pedir los trámites en línea. Cada imagen ocupa una página.', 'Puts photos of receipts, homework or cards into a PDF, which is what online paperwork usually asks for. Each picture takes one page.'],
    [['Elige tus imágenes PNG, JPG o WebP y ordénalas.', 'Choose your PNG, JPG or WebP pictures and put them in order.'], ['Selecciona carta, A4 o el tamaño de la imagen, y el margen.', 'Pick letter, A4 or the size of the picture, and the margin.'], ['Presiona Ejecutar y revisa el PDF antes de bajarlo.', 'Press Run and check the PDF before downloading it.']],
    [
      [['¿Qué tamaño de página conviene?', 'Which page size should I use?'], ['Carta si lo vas a imprimir en México o Estados Unidos y A4 en casi todos los demás países. "Igual a la imagen" evita bordes blancos.', 'Letter for printing in Mexico or the United States, and A4 almost everywhere else. "Same as image" avoids white borders.']],
      [['El PDF pesa mucho, ¿qué hago?', 'The PDF is too large. What can I do?'], ['Reduce antes las fotos con el compresor de imágenes; limitar el ancho a unos 1600 píxeles suele bastar para leer un documento.', 'Shrink the photos first with the image compressor; limiting the width to about 1600 pixels is usually enough to read a document.']],
    ],
  ],
  'F2-19': [
    ['Las fotos del celular suelen pesar varios megas y muchos formularios no las aceptan. Aquí les cambias el formato, el tamaño y la calidad, una por una o muchas juntas.', 'Phone photos often weigh several megabytes and many forms reject them. Here you change their format, size and quality, one by one or many together.'],
    [['Elige una o varias imágenes.', 'Choose one or more pictures.'], ['Selecciona el formato y, si quieres, un ancho o alto máximo.', 'Pick the format and, if you like, a maximum width or height.'], ['Ejecuta, compara el peso y descarga.', 'Run it, compare the size and download.']],
    [
      [['¿Qué formato elijo?', 'Which format should I choose?'], ['JPG para fotos y trámites, PNG para logos o dibujos con fondo transparente, y WebP para páginas web, porque pesa menos.', 'JPG for photos and paperwork, PNG for logos or drawings with a transparent background, and WebP for websites, because it weighs less.']],
      [['¿Qué calidad conviene?', 'Which quality is best?'], ['Entre 75 y 85 casi no se nota la diferencia y el archivo baja mucho. Para reducir más, limita también el ancho.', 'Between 75 and 85 the difference is hard to see and the file gets much smaller. To shrink it further, limit the width as well.']],
    ],
  ],
  'F2-36A': [
    ['Crea un código para el menú de un negocio, la clave de Wi-Fi de una sala, tu WhatsApp o tus datos de contacto. Al escanearlo, el teléfono abre la información directamente.', 'Creates a code for the menu of a business, the Wi-Fi password of a room, your WhatsApp or your contact details. When scanned, the phone opens the information directly.'],
    [['Elige qué lleva el código y llena los datos.', 'Choose what the code holds and fill in the details.'], ['Ajusta color, tamaño y resistencia.', 'Set the colour, size and resistance.'], ['Pruébalo con tu teléfono y descárgalo.', 'Test it with your phone and download it.']],
    [
      [['¿El código caduca?', 'Does the code expire?'], ['No. La información va dentro del dibujo y no depende de esta página. Pero si enlaza a un sitio y ese sitio cierra, el enlace dejará de abrir.', 'No. The information is inside the drawing and does not depend on this page. But if it links to a site that closes, the link will stop opening.']],
      [['¿Qué archivo mando a la imprenta?', 'Which file do I send to the printer?'], ['El SVG, porque se puede agrandar sin perder nitidez. Deja el borde blanco alrededor: los teléfonos lo necesitan para leerlo.', 'The SVG, because it can be enlarged without losing sharpness. Leave the white border around it: phones need it to read the code.']],
    ],
  ],
  'F2-36B': [
    ['Muestra lo que contiene un código que tienes en una foto o captura de pantalla, cuando no puedes apuntarle con otro teléfono o no te da confianza abrirlo.', 'Shows what is inside a code you have in a photo or screenshot, when you cannot point another phone at it or do not trust it enough to open it.'],
    [['Elige la imagen, o pega una captura con Ctrl + V.', 'Choose the picture, or paste a screenshot with Ctrl + V.'], ['Presiona Ejecutar.', 'Press Run.'], ['Lee el contenido y decide si quieres abrirlo.', 'Read the content and decide whether to open it.']],
    [
      [['¿Cómo sé si un enlace es seguro?', 'How do I know if a link is safe?'], ['Fíjate en el dominio, la parte antes de la primera diagonal. Desconfía si imita a un banco o tienda con letras de más, o si pide claves.', 'Look at the domain, the part before the first slash. Be wary if it imitates a bank or shop with extra letters, or if it asks for passwords.']],
      [['No encuentra el código, ¿qué hago?', 'It does not find the code. What can I do?'], ['Recorta la imagen alrededor del código y procura que se vea completo, de frente y sin reflejos.', 'Crop the picture around the code and make sure it is complete, straight and without reflections.']],
    ],
  ],
};
