import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F2-18A': [
    ['Sirve para entregar un solo archivo cuando te piden varios documentos juntos: identificación, comprobante de domicilio y solicitud, por ejemplo. Las páginas se copian tal como están, sin volver a comprimirlas.', 'Useful when several documents must be delivered as one file: an ID, a proof of address and an application, for example. Pages are copied as they are, without compressing them again.'],
    [['Elige todos los PDF; puedes seleccionar varios a la vez.', 'Choose all the PDFs; you can select several at once.'], ['Usa las flechas de la lista para ponerlos en orden.', 'Use the arrows in the list to put them in order.'], ['Presiona Ejecutar, revisa el resultado y descárgalo.', 'Press Run, check the result and download it.']],
    [
      [['¿Baja la calidad de las páginas?', 'Do the pages lose quality?'], ['No. Se copia el contenido original de cada página, con sus letras e imágenes.', 'No. The original content of each page is copied, with its letters and pictures.']],
      [['¿Qué pasa si un PDF está firmado?', 'What if a PDF is signed?'], ['Una firma electrónica deja de ser válida al cambiar el archivo. La herramienta lo avisa; conserva también el documento firmado original.', 'An electronic signature stops being valid when the file changes. The tool warns you; keep the original signed document too.']],
    ],
  ],
  'F2-18B': [
    ['Útil para enviar solo las hojas que importan de un documento largo, o para separar en archivos distintos lo que se escaneó junto.', 'Useful for sending only the relevant sheets of a long document, or for splitting into separate files what was scanned together.'],
    [['Elige el PDF.', 'Choose the PDF.'], ['Indica si quieres un solo PDF, uno por cada rango o uno por página.', 'Say whether you want a single PDF, one per range or one per page.'], ['Escribe las páginas, como 1-3, 5, y presiona Ejecutar.', 'Type the pages, such as 1-3, 5, and press Run.']],
    [
      [['¿Cómo escribo las páginas?', 'How do I write the pages?'], ['Con números y guiones separados por comas. Se respeta el orden: "3, 1" pone primero la página 3.', 'With numbers and hyphens separated by commas. The order is kept: "3, 1" puts page 3 first.']],
      [['Prefiero ver las páginas, ¿se puede?', 'I would rather see the pages. Is that possible?'], ['Sí, en "Organizar páginas de PDF" aparecen en pequeño y las arrastras con el mouse o el dedo.', 'Yes. "Organize PDF pages" shows them as small pictures that you drag with the mouse or your finger.']],
    ],
  ],
  'F2-28': [
    ['Para completar una solicitud sin imprimirla: llena los campos que ya trae el PDF, escribe donde no los hay y agrega casillas o campos para que otra persona los llene.', 'To complete an application without printing it: fill in the fields the PDF already has, type where there are none and add checkboxes or fields for someone else to fill in.'],
    [['Abre el PDF.', 'Open the PDF.'], ['Haz clic en un campo para llenarlo, o elige una herramienta para escribir, tapar o crear un campo.', 'Click a field to fill it in, or choose a tool to type, cover or create a field.'], ['Revisa las páginas y descarga la copia editada.', 'Check the pages and download the edited copy.']],
    [
      [['¿Puedo cambiar un texto que ya está impreso en la página?', 'Can I change text that is already printed on the page?'], ['No directamente. Puedes taparlo y escribir encima, o convertir el PDF a Word si necesitas modificar párrafos completos.', 'Not directly. You can cover it and type on top, or convert the PDF to Word if you need to change whole paragraphs.']],
      [['¿Tapar sirve para ocultar datos confidenciales?', 'Does covering hide confidential data?'], ['No. El contenido sigue dentro del archivo y alguien podría recuperarlo. Para compartir datos delicados, elimina la página o usa otra versión del documento.', 'No. The content is still inside the file and someone could recover it. To share sensitive documents, remove the page or use another version.']],
    ],
  ],
  'F2-31A': [
    ['Recupera un contrato, una carta o un informe en PDF para seguir trabajándolo en Word. Reconstruye párrafos, tablas, imágenes, columnas y encabezados en un archivo .docx.', 'Recovers a contract, letter or report from a PDF so that you can keep working on it in Word. It rebuilds paragraphs, tables, pictures, columns and headers in a .docx file.'],
    [['Elige el PDF.', 'Choose the PDF.'], ['Escribe las páginas que necesitas, o déjalo vacío para convertir todas.', 'Type the pages you need, or leave it empty to convert them all.'], ['Desactiva "Conservar los cortes de página" si quieres que el texto corra de seguido, y ejecuta.', 'Turn off "Keep the page breaks" if you want the text to flow, and run it.']],
    [
      [['¿Funciona con un documento escaneado?', 'Does it work with a scanned document?'], ['No para editar el texto: un escaneo es una foto y esta herramienta no reconoce letras dentro de las fotos.', 'Not for editing the text: a scan is a photo, and this tool does not recognize letters inside photos.']],
      [['¿Por qué cambió un poco el diseño?', 'Why did the layout change a little?'], ['El PDF guarda la posición de cada letra, no los párrafos. Al reconstruirlos puede variar el espacio, sobre todo en diseños con muchas columnas.', 'A PDF stores the position of each letter, not the paragraphs. Rebuilding them may change the spacing, above all in designs with many columns.']],
    ],
  ],
  'F2-31B': [
    ['Evita volver a capturar estados de cuenta, listas de precios o reportes: detecta las tablas del PDF y las coloca en celdas, con importes y fechas listos para sumar y ordenar.', 'Saves you from retyping statements, price lists or reports: it detects the tables in the PDF and places them in cells, with amounts and dates ready to add up and sort.'],
    [['Elige el PDF y, si quieres, las páginas.', 'Choose the PDF and, if you like, the pages.'], ['Decide si cada página va en su hoja o todo en una sola.', 'Decide whether each page gets its own sheet or everything goes in one.'], ['Ejecuta y compara algunos totales con el documento original.', 'Run it and compare a few totals with the original document.']],
    [
      [['¿Por qué unos códigos quedan como texto?', 'Why do some codes stay as text?'], ['Para no perder los ceros del inicio. Un folio como 00125 se convertiría en 125 si se guardara como número.', 'So as not to lose the leading zeros. A code such as 00125 would become 125 if it were stored as a number.']],
      [['¿Qué hago si mezcló dos columnas?', 'What if it merged two columns?'], ['Suele pasar cuando la tabla no tiene líneas y el texto está muy junto. Prueba con la opción "Solo las tablas" o convierte menos páginas a la vez.', 'It tends to happen when the table has no lines and the text is close together. Try "Only the tables" or convert fewer pages at a time.']],
    ],
  ],
  'F2-31C': [
    ['Recupera una presentación de la que solo tienes el PDF. Cada página se vuelve una diapositiva: el texto se puede editar y los dibujos quedan de fondo.', 'Recovers a presentation when all you have is the PDF. Each page becomes a slide: the text can be edited and the drawings stay in the background.'],
    [['Elige el PDF.', 'Choose the PDF.'], ['Indica las páginas o deja el campo vacío.', 'Type the pages or leave the field empty.'], ['Ejecuta y abre el archivo .pptx en tu programa de presentaciones.', 'Run it and open the .pptx file in your presentation program.']],
    [
      [['¿Vuelven las animaciones?', 'Do the animations come back?'], ['No. El PDF no las guarda, así que no hay forma de recuperarlas.', 'No. A PDF does not store them, so there is no way to recover them.']],
      [['¿Puedo mover los dibujos?', 'Can I move the drawings?'], ['No por separado: los dibujos y las imágenes forman el fondo de la diapositiva. El texto sí se mueve y se edita.', 'Not separately: drawings and pictures form the background of the slide. The text can be moved and edited.']],
    ],
  ],
  'F2-31D': [
    ['Convierte una página en imagen para enviarla por mensaje o ponerla en una presentación. También puede sacar solo las fotos que hay dentro del PDF.', 'Turns a page into a picture to send in a message or place in a presentation. It can also take out just the photos inside the PDF.'],
    [['Elige el PDF y qué quieres guardar: páginas completas o fotos.', 'Choose the PDF and what to save: whole pages or photos.'], ['Selecciona formato y calidad.', 'Pick the format and the quality.'], ['Ejecuta y descarga las imágenes.', 'Run it and download the pictures.']],
    [
      [['¿PNG o JPG?', 'PNG or JPG?'], ['PNG deja las letras más nítidas. JPG pesa menos y conviene si la página es casi toda una fotografía.', 'PNG keeps letters sharper. JPG weighs less and suits pages that are mostly a photograph.']],
      [['¿Qué calidad elijo?', 'Which quality should I choose?'], ['72 puntos basta para verla en pantalla, 150 para compartir y 300 para imprimir. A mayor calidad, más peso.', '72 dots are enough for a screen, 150 for sharing and 300 for printing. The higher the quality, the larger the file.']],
    ],
  ],
  'F2-31E': [
    ['Saca el texto de un artículo o informe para citarlo, buscar en él o pegarlo en otro lugar, sin los saltos de línea raros que aparecen al copiar desde el PDF.', 'Takes the text out of an article or report to quote it, search it or paste it elsewhere, without the odd line breaks that appear when copying from a PDF.'],
    [['Elige el PDF.', 'Choose the PDF.'], ['Selecciona texto simple, Markdown o página web.', 'Pick plain text, Markdown or web page.'], ['Quita los encabezados repetidos si estorban, ejecuta y copia el resultado.', 'Remove repeated headers if they get in the way, run it and copy the result.']],
    [
      [['¿Cuándo conviene Markdown?', 'When is Markdown better?'], ['Cuando quieres conservar títulos y listas para usarlos en notas, documentación o un blog.', 'When you want to keep headings and lists for notes, documentation or a blog.']],
      [['¿Por qué no salió texto?', 'Why is there no text?'], ['Probablemente las páginas son fotos o escaneos. Si no puedes seleccionar letras al abrir el PDF, tampoco hay texto que sacar.', 'The pages are probably photos or scans. If you cannot select letters when you open the PDF, there is no text to take out.']],
    ],
  ],
  'F2-32A': [
    ['Convierte tus documentos .docx en PDF para que se vean igual en cualquier equipo y nadie los cambie por accidente. No necesitas tener Word instalado.', 'Turns your .docx documents into PDFs so that they look the same on any device and nobody changes them by accident. You do not need Word installed.'],
    [['Elige uno o varios documentos de Word.', 'Choose one or more Word documents.'], ['Presiona Ejecutar.', 'Press Run.'], ['Revisa las páginas en grande y descarga el PDF.', 'Check the pages in the large viewer and download the PDF.']],
    [
      [['¿Por qué cambió el tipo de letra?', 'Why did the font change?'], ['Se usan letras de medidas parecidas cuando la original no está disponible, por eso algún renglón puede cortarse en otro punto.', 'Letters of similar size are used when the original font is not available, so a line may break at a different point.']],
      [['Mi archivo termina en .doc, ¿qué hago?', 'My file ends in .doc. What do I do?'], ['Ábrelo en Word, LibreOffice o Google Docs y guárdalo como .docx. El formato antiguo no se puede leer aquí.', 'Open it in Word, LibreOffice or Google Docs and save it as .docx. The old format cannot be read here.']],
    ],
  ],
  'F2-32B': [
    ['Prepara una hoja de cálculo para enviarla o imprimirla sin que se corten las columnas. Incluye todas las hojas del libro y también acepta CSV.', 'Prepares a spreadsheet for sending or printing without cutting off columns. It includes every sheet of the workbook and also takes CSV files.'],
    [['Elige el libro .xlsx o el CSV.', 'Choose the .xlsx workbook or the CSV.'], ['Selecciona el tamaño y la orientación; "La más conveniente" decide por ti.', 'Pick the size and orientation; "Whichever fits best" decides for you.'], ['Ejecuta y revisa que se lean todas las columnas.', 'Run it and check that every column can be read.']],
    [
      [['La letra salió muy pequeña, ¿por qué?', 'Why are the letters so small?'], ['La tabla es muy ancha y se redujo para caber. Usa orientación horizontal, papel oficio o desactiva "Ajustar al ancho de la página".', 'The table is very wide and was shrunk to fit. Use landscape, legal paper or turn off "Fit to the page width".']],
      [['¿Se calculan las fórmulas?', 'Are formulas calculated?'], ['Se muestra el último valor que guardó tu programa de hojas de cálculo; no se vuelven a calcular.', 'The last value saved by your spreadsheet program is shown; they are not calculated again.']],
    ],
  ],
  'F2-32C': [
    ['Convierte una presentación .pptx en un PDF fácil de enviar, imprimir o subir a una plataforma escolar, con una página por diapositiva.', 'Turns a .pptx presentation into a PDF that is easy to send, print or upload to a school platform, with one page per slide.'],
    [['Elige una o varias presentaciones.', 'Choose one or more presentations.'], ['Presiona Ejecutar.', 'Press Run.'], ['Revisa cada diapositiva y descarga el PDF.', 'Check each slide and download the PDF.']],
    [
      [['¿Qué pasa con videos y animaciones?', 'What happens to videos and animations?'], ['No se incluyen: un PDF es estático. Si un objeto aparece en varios pasos, se verá todo a la vez.', 'They are left out: a PDF is static. If objects appear in several steps, all of them are shown at once.']],
      [['¿Puedo convertir archivos .ppt?', 'Can I convert .ppt files?'], ['Primero guárdalos como .pptx desde PowerPoint, LibreOffice o Google Slides.', 'Save them as .pptx first from PowerPoint, LibreOffice or Google Slides.']],
    ],
  ],
  'F2-32D': [
    ['Crea un PDF presentable desde un texto escrito a mano, un archivo Markdown o el contenido de una página HTML, con títulos, listas, tablas y número de página.', 'Creates a tidy PDF from typed text, a Markdown file or the content of an HTML page, with headings, lists, tables and page numbers.'],
    [['Escribe, pega o abre el texto.', 'Type, paste or open the text.'], ['Elige el tamaño de página y ponle nombre al documento.', 'Choose the page size and name the document.'], ['Ejecuta y revisa el PDF.', 'Run it and check the PDF.']],
    [
      [['¿Cómo hago un título?', 'How do I make a heading?'], ['En Markdown, empieza el renglón con # y un espacio. Con ## obtienes un subtítulo y con - una lista.', 'In Markdown, start the line with # and a space. Use ## for a subheading and - for a list.']],
      [['¿Una página HTML queda igual que en internet?', 'Does an HTML page look the same as online?'], ['No. Se toma el contenido, no el diseño, y no se descargan imágenes de otros sitios.', 'No. The content is taken, not the design, and no pictures are downloaded from other sites.']],
    ],
  ],
  'F2-33A': [
    ['Convierte el PDF en texto para incluirlo en un JSON, probar una API o guardarlo en un campo de base de datos que solo admite letras.', 'Turns the PDF into text to include it in JSON, test an API or store it in a database field that only takes letters.'],
    [['Elige un PDF de hasta 25 MiB.', 'Choose a PDF of up to 25 MiB.'], ['Selecciona solo el código, con prefijo data: o en renglones de 76 letras.', 'Pick the code alone, with the data: prefix or in lines of 76 letters.'], ['Ejecuta y copia o descarga el texto.', 'Run it and copy or download the text.']],
    [
      [['¿Base64 protege el documento?', 'Does Base64 protect the document?'], ['No. Es otra forma de escribir el mismo archivo y cualquiera puede revertirla. Para protegerlo, ponle contraseña al PDF.', 'No. It is another way to write the same file and anyone can reverse it. To protect it, add a password to the PDF.']],
      [['¿Por qué el código pesa más?', 'Why is the code larger?'], ['Usa cuatro letras por cada tres bytes, así que crece cerca de un tercio.', 'It uses four letters for every three bytes, so it grows by about a third.']],
    ],
  ],
  'F2-33B': [
    ['Muestra el documento que hay detrás de un código Base64, como el que devuelve una API de facturación o el que encuentras en una base de datos.', 'Shows the document behind a Base64 code, such as the one returned by an invoicing API or found in a database.'],
    [['Pega el código, o elige el archivo de texto que lo contiene.', 'Paste the code, or choose the text file that contains it.'], ['Ponle nombre al PDF si quieres.', 'Name the PDF if you like.'], ['Ejecuta, míralo en grande y descárgalo.', 'Run it, view it large and download it.']],
    [
      [['Dice que no es un PDF, ¿por qué?', 'It says it is not a PDF. Why?'], ['El código puede estar incompleto o contener otro tipo de archivo. Un PDF en Base64 suele empezar con "JVBERi0".', 'The code may be incomplete or hold another kind of file. A PDF in Base64 usually starts with "JVBERi0".']],
      [['¿Debo quitar el prefijo data:?', 'Should I remove the data: prefix?'], ['No hace falta. Se acepta con o sin él, y también con saltos de línea.', 'There is no need. It is accepted with or without it, and with line breaks too.']],
    ],
  ],
  'F2-34': [
    ['Corrige documentos escaneados al revés, elimina hojas en blanco o arma un expediente con páginas de varios archivos, viendo siempre lo que haces.', 'Fixes documents scanned upside down, removes blank sheets or builds a file with pages from several documents, always seeing what you do.'],
    [['Abre un PDF, y agrega otros si los necesitas.', 'Open a PDF, and add others if you need them.'], ['Arrastra las páginas o usa sus botones para girar, borrar o duplicar.', 'Drag the pages or use their buttons to turn, delete or duplicate them.'], ['Guarda y descarga el nuevo documento.', 'Save and download the new document.']],
    [
      [['Borré una página por error, ¿se puede recuperar?', 'I deleted a page by mistake. Can I get it back?'], ['Sí, con Deshacer. Además, tu archivo original no cambia.', 'Yes, with Undo. Your original file does not change either.']],
      [['¿La página borrada sigue escondida en el archivo?', 'Is the deleted page still hidden in the file?'], ['No. El documento nuevo se arma solo con las páginas que dejaste.', 'No. The new document is built only from the pages you kept.']],
    ],
  ],
  'F2-35': [
    ['Pon tu rúbrica en un formato o contrato sin imprimir, firmar y escanear. Puedes dibujarla, usar una foto de tu firma en papel o escribir tu nombre.', 'Put your signature on a form or contract without printing, signing and scanning. You can draw it, use a photo of your signature on paper or type your name.'],
    [['Abre el PDF y crea tu firma.', 'Open the PDF and create your signature.'], ['Toca la página donde va, y ajusta tamaño y posición.', 'Tap the page where it goes, and adjust size and position.'], ['Agrega fecha o texto si hace falta y descarga la copia firmada.', 'Add the date or text if needed and download the signed copy.']],
    [
      [['¿Tiene validez legal?', 'Is it legally valid?'], ['Es una imagen de tu firma, no una firma electrónica con certificado como la e.firma. Pregunta a quien recibe el documento si la acepta.', 'It is a picture of your signature, not an electronic signature with a certificate. Ask whoever receives the document whether they accept it.']],
      [['¿Se guarda mi firma?', 'Is my signature stored?'], ['No. Desaparece al cerrar la página y no se envía a ningún lado.', 'No. It disappears when you close the page and is not sent anywhere.']],
    ],
  ],
  'F2-37A': [
    ['Indica para qué se entrega un documento ("Solo para trámite de renta"), márcalo como borrador o confidencial, o coloca tu logo en todas las páginas.', 'States what a document is for ("Only for rental application"), marks it as a draft or confidential, or places your logo on every page.'],
    [['Elige un texto o tu logo.', 'Choose a text or your logo.'], ['Ajusta lugar, tamaño, color e intensidad.', 'Set the place, size, colour and strength.'], ['Elige el PDF, ejecuta y comprueba que el contenido se lea bien.', 'Choose the PDF, run it and check that the content can still be read.']],
    [
      [['¿Qué intensidad conviene?', 'Which strength should I use?'], ['Entre 15 y 30 se ve la marca sin estorbar la lectura. Súbela si la página tiene fondo oscuro.', 'Between 15 and 30 the mark is visible without getting in the way. Raise it if the page has a dark background.']],
      [['¿Alguien podría quitarla?', 'Could someone remove it?'], ['Sí, con un programa de edición. Desanima el mal uso de una copia, pero no lo impide.', 'Yes, with an editing program. It discourages misuse of a copy, but does not prevent it.']],
    ],
  ],
  'F2-37B': [
    ['Agrega el número a tesis, manuales, expedientes o contratos que se armaron con varios archivos y quedaron sin numeración.', 'Adds page numbers to theses, manuals, case files or contracts that were put together from several files and ended up without them.'],
    [['Elige el formato y el lugar del número.', 'Choose the format and the place of the number.'], ['Indica desde qué página se numera y con qué número empieza.', 'Say from which page to number and which number comes first.'], ['Elige el PDF, ejecuta y revisa el resultado.', 'Choose the PDF, run it and check the result.']],
    [
      [['¿Cómo dejo la portada sin número?', 'How do I leave the cover without a number?'], ['Escribe 2 en "Numerar desde la página". Si quieres que esa hoja sea la 1, deja 1 en "Primer número".', 'Type 2 in "Start on page". If you want that sheet to be number 1, leave 1 in "First number".']],
      [['Mi PDF ya tenía números, ¿se reemplazan?', 'My PDF already had numbers. Are they replaced?'], ['No, se agregan otros. Elige un lugar distinto para que no queden encimados.', 'No, new ones are added. Choose a different place so that they do not overlap.']],
    ],
  ],
  'F2-37C': [
    ['Protege recibos de nómina, estados de cuenta o contratos antes de enviarlos, o quita la contraseña de un PDF tuyo que ya no la necesita.', 'Protects payslips, statements or contracts before sending them, or removes the password from a PDF of yours that no longer needs it.'],
    [['Elige poner o quitar la contraseña.', 'Choose whether to add or remove the password.'], ['Escríbela, y repítela si la estás poniendo.', 'Type it, and repeat it if you are adding one.'], ['Elige el PDF, ejecuta y descarga la copia.', 'Choose the PDF, run it and download the copy.']],
    [
      [['Olvidé la contraseña, ¿la pueden recuperar?', 'I forgot the password. Can you recover it?'], ['No. No se guarda en ningún lado y el cifrado AES-256 no permite saltarla. Conserva una copia sin proteger en un lugar seguro.', 'No. It is not stored anywhere and AES-256 encryption cannot be bypassed. Keep an unprotected copy in a safe place.']],
      [['¿Cómo la comparto?', 'How should I share it?'], ['Por un medio distinto al del archivo: si envías el PDF por correo, manda la contraseña por mensaje o llamada.', 'Through a different channel from the file: if you email the PDF, send the password by message or phone.']],
    ],
  ],
  'F3-06': [
    ['Reduce un PDF para que pase el límite de un correo o de un portal de trámites. Funciona mejor con documentos que tienen fotos o páginas escaneadas.', 'Shrinks a PDF so that it fits the limit of an email or an official website. It works best with documents that have photos or scanned pages.'],
    [['Elige el PDF.', 'Choose the PDF.'], ['Empieza con el perfil "Equilibrado".', 'Start with the "Balanced" profile.'], ['Ejecuta, compara el antes y el después, y prueba otro perfil si hace falta.', 'Run it, compare before and after, and try another profile if needed.']],
    [
      [['¿Por qué casi no bajó de peso?', 'Why did it hardly get smaller?'], ['Los tres primeros perfiles reducen las fotos JPG. Si el PDF es casi todo texto, ya pesa poco y no hay mucho que reducir.', 'The first three profiles reduce JPG photos. If the PDF is mostly text, it is already light and there is not much to reduce.']],
      [['¿Se ven peor las letras?', 'Do the letters look worse?'], ['El texto normal no cambia. En un escaneo las letras son parte de la foto, así que revisa que se lean antes de entregarlo.', 'Normal text does not change. In a scan the letters are part of the photo, so check that they can be read before delivering it.']],
    ],
  ],
};
