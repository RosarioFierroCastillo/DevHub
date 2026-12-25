import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F1-04': [
    ['Encuentra la palabra que cambió entre dos versiones de un correo, una cláusula o un archivo de configuración, sin leer todo dos veces.', 'Finds the word that changed between two versions of an email, a clause or a settings file, without reading everything twice.'],
    [['Pega el texto original en A.', 'Paste the original text in A.'], ['Pega el modificado en B.', 'Paste the modified one in B.'], ['Elige comparar por línea, palabra o carácter y revisa lo marcado.', 'Choose to compare by line, word or character and check what is highlighted.']],
    [
      [['¿Qué nivel uso?', 'Which level should I use?'], ['Línea para código, palabra para textos y contratos, carácter para claves o números largos.', 'Line for code, word for text and contracts, character for keys or long numbers.']],
      [['Marca todo como distinto, ¿por qué?', 'It shows everything as different. Why?'], ['Quizá cambian los saltos de línea entre Windows y Linux, o hay espacios al final. Actívalo en las opciones para ignorarlos.', 'Line breaks may differ between Windows and Linux, or there may be spaces at the end. Turn on the options to ignore them.']],
    ],
  ],
  'F1-07': [
    ['Ordena un JSON ilegible y señala el renglón exacto donde falta una coma o sobra una llave.', 'Tidies unreadable JSON and points to the exact line where a comma is missing or a brace is extra.'],
    [['Pega el JSON.', 'Paste the JSON.'], ['Elige verlo con sangría o compacto.', 'Choose indented or compact.'], ['Corrige lo que se señale y copia el resultado.', 'Correct what it points out and copy the result.']],
    [
      [['¿Cuáles son los errores más comunes?', 'What are the most common mistakes?'], ['Una coma después del último elemento, comillas simples en lugar de dobles y comentarios, que JSON no permite.', 'A comma after the last item, single quotes instead of double ones and comments, which JSON does not allow.']],
      [['¿Qué pasa con los números muy largos?', 'What happens with very long numbers?'], ['Se conservan tal cual. Otros formateadores los redondean y cambian los últimos dígitos sin avisar.', 'They are kept as they are. Other formatters round them and change the last digits without warning.']],
    ],
  ],
  'F1-08': [
    ['Crea las clases de C# que necesitas para leer la respuesta de una API, a partir de un ejemplo en JSON.', 'Creates the C# classes you need to read the response of an API, from a JSON example.'],
    [['Pega un ejemplo del JSON.', 'Paste an example of the JSON.'], ['Escribe el nombre de la clase y elige la biblioteca.', 'Type the name of the class and choose the library.'], ['Copia el código en tu proyecto.', 'Copy the code into your project.']],
    [
      [['¿Clases o records?', 'Classes or records?'], ['Records si solo vas a leer los datos. Clases si los modificas después de crearlos.', 'Records if you will only read the data. Classes if you change it after creating it.']],
      [['¿Por qué un campo salió como object?', 'Why did a field come out as object?'], ['En el ejemplo venía nulo o vacío y no se puede saber su tipo. Usa un ejemplo con todos los datos llenos.', 'It was null or empty in the example, so its type is unknown. Use an example with every value filled in.']],
    ],
  ],
  'F1-10': [
    ['Ordena un XML, como una factura electrónica o un archivo de configuración, y comprueba que todas sus etiquetas cierren bien.', 'Tidies an XML file, such as an electronic invoice or a settings file, and checks that every tag closes properly.'],
    [['Pega el XML.', 'Paste the XML.'], ['Elige la sangría o el modo compacto.', 'Choose the indentation or the compact mode.'], ['Copia el resultado o corrige el error señalado.', 'Copy the result or fix the error it points out.']],
    [
      [['¿Valida contra un esquema XSD?', 'Does it validate against an XSD schema?'], ['No. Revisa que esté bien escrito, no que tenga los campos que exige cada formato.', 'No. It checks that it is well formed, not that it has the fields each format requires.']],
      [['¿Por qué rechaza mi DOCTYPE?', 'Why does it reject my DOCTYPE?'], ['Esa parte puede usarse para leer archivos ajenos. Por seguridad no se procesa; quítala y vuelve a intentar.', 'That part can be used to read other files. For security it is not processed; remove it and try again.']],
    ],
  ],
  'F1-16': [
    ['Prueba una expresión regular con tu propio texto y ve qué encuentra, qué captura cada grupo y cómo quedaría un reemplazo.', 'Test a regular expression on your own text and see what it finds, what each group captures and how a replacement would look.'],
    [['Escribe la expresión sin diagonales.', 'Type the expression without slashes.'], ['Marca las banderas y pega el texto.', 'Tick the flags and paste the text.'], ['Revisa las coincidencias y ajusta.', 'Check the matches and adjust.']],
    [
      [['Funciona aquí y no en mi programa, ¿por qué?', 'It works here but not in my program. Why?'], ['Aquí se usa la variante de JavaScript. Python, .NET o PostgreSQL cambian algunos símbolos.', 'The JavaScript variant is used here. Python, .NET or PostgreSQL change some symbols.']],
      [['¿Por qué se detuvo la prueba?', 'Why did the test stop?'], ['Pasó de un segundo. Ocurre con repeticiones dentro de otras, como (a+)+, que también harían lento a tu programa.', 'It took more than a second. This happens with repetitions inside others, such as (a+)+, which would slow your program too.']],
    ],
  ],
  'F2-05A': [
    ['Pone en orden una lista de nombres, precios o archivos sin abrir una hoja de cálculo.', 'Puts a list of names, prices or files in order without opening a spreadsheet.'],
    [['Pega una línea por elemento.', 'Paste one item per line.'], ['Elige el tipo de orden.', 'Choose the kind of order.'], ['Copia la lista ordenada.', 'Copy the sorted list.']],
    [
      [['¿Qué es el orden natural?', 'What is natural order?'], ['El que entiende los números dentro del texto: pone "foto2" antes de "foto10", al contrario del alfabético.', 'The one that understands numbers inside text: it puts "photo2" before "photo10", unlike alphabetical order.']],
      [['¿Puedo quitar repetidos también?', 'Can I remove repeats too?'], ['Sí, pasa el resultado por "Eliminar duplicados".', 'Yes, run the result through the duplicate remover.']],
    ],
  ],
  'F2-05B': [
    ['Convierte una columna en un solo renglón separado por comas, por ejemplo para pegar muchos correos en el campo "Para" de un mensaje.', 'Turns a column into a single line separated by commas, for example to paste many emails into the "To" field of a message.'],
    [['Pega las líneas.', 'Paste the lines.'], ['Escribe el separador y, si hace falta, algo antes y después de cada una.', 'Type the separator and, if needed, something before and after each one.'], ['Copia el resultado.', 'Copy the result.']],
    [
      [['¿Cómo pongo comillas a cada valor?', 'How do I put quotes around each value?'], ['Escribe una comilla en el prefijo y otra en el sufijo.', 'Type a quote in the prefix and another in the suffix.']],
      [['¿Qué son \\n y \\t?', 'What are \\n and \\t?'], ['La forma de escribir un salto de línea y un tabulador en el separador.', 'The way to write a line break and a tab in the separator.']],
    ],
  ],
  'F2-05C': [
    ['Divide un texto largo en renglones: etiquetas separadas por comas, direcciones con punto y coma o rutas con diagonales.', 'Splits long text into lines: tags separated by commas, addresses with semicolons or paths with slashes.'],
    [['Pega el texto.', 'Paste the text.'], ['Escribe el separador.', 'Type the separator.'], ['Quita espacios y partes vacías si quieres, y copia.', 'Remove spaces and empty parts if you like, and copy.']],
    [
      [['¿Puedo separar por una palabra?', 'Can I split by a word?'], ['Sí. El separador puede tener varios caracteres, como " y " o " - ".', 'Yes. The separator can have several characters, such as " and " or " - ".']],
      [['¿Sirve para un CSV con comillas?', 'Does it work for a CSV with quotes?'], ['No, cortaría las comas que están dentro de las comillas. Usa "Reparador de CSV" o "CSV a Excel".', 'No, it would cut the commas inside the quotes. Use the CSV repair tool or "CSV to Excel".']],
    ],
  ],
  'F2-05D': [
    ['Limpia textos copiados de PDF, correos o páginas web, que suelen traer espacios dobles, renglones vacíos o caracteres que no se ven.', 'Cleans text copied from PDFs, emails or web pages, which often brings double spaces, empty lines or characters you cannot see.'],
    [['Pega el texto.', 'Paste the text.'], ['Marca solo lo que quieres quitar.', 'Tick only what you want to remove.'], ['Copia el resultado.', 'Copy the result.']],
    [
      [['¿Qué son los caracteres invisibles?', 'What are invisible characters?'], ['Marcas que no se ven pero hacen que dos textos iguales no coincidan o que una contraseña falle al pegarla.', 'Marks you cannot see that make two equal texts not match or a password fail when pasted.']],
      [['¿Quitar acentos cambia la ñ?', 'Does removing accents change the ñ?'], ['No. La ñ es otra letra y se conserva.', 'No. The ñ is a letter of its own and is kept.']],
    ],
  ],
  'F2-06A': [
    ['Saca los correos, teléfonos, enlaces, fechas o números que están perdidos dentro de un texto largo, en una lista lista para copiar.', 'Pulls the emails, phone numbers, links, dates or numbers buried in a long text into a list ready to copy.'],
    [['Marca qué quieres encontrar.', 'Tick what you want to find.'], ['Pega el texto.', 'Paste the text.'], ['Activa "Sin repetidos" si hace falta y copia.', 'Turn on "Unique only" if needed and copy.']],
    [
      [['¿Por qué faltó un teléfono?', 'Why is a phone number missing?'], ['Se buscan los formatos habituales. Uno escrito con letras o separaciones raras puede pasar desapercibido.', 'The usual formats are searched. One written with letters or odd separators may go unnoticed.']],
      [['¿Puedo usar los correos para enviar publicidad?', 'Can I use the emails to send advertising?'], ['Solo si esas personas dieron permiso. Muchas leyes de datos personales lo exigen.', 'Only if those people gave permission. Many data protection laws require it.']],
    ],
  ],
  'F2-06B': [
    ['Hace de una vez muchos cambios de texto, como actualizar nombres, precios o códigos en un documento, en lugar de repetir Buscar y reemplazar.', 'Makes many text changes at once, such as updating names, prices or codes in a document, instead of repeating Find and replace.'],
    [['Pega el texto.', 'Paste the text.'], ['Escribe una regla por línea.', 'Type one rule per line.'], ['Revisa el resultado y cópialo.', 'Check the result and copy it.']],
    [
      [['¿Importa el orden?', 'Does the order matter?'], ['Sí. Cada regla trabaja sobre lo que dejó la anterior. Pon primero los textos más largos.', 'Yes. Each rule works on what the previous one left. Put the longest texts first.']],
      [['Cambió parte de otra palabra, ¿cómo lo evito?', 'It changed part of another word. How do I avoid that?'], ['Activa "Solo palabras completas". Así "sol" no cambia dentro de "solución".', 'Turn on "Whole words only". That way "sun" does not change inside "sunday".']],
    ],
  ],
  'F2-06C': [
    ['Cuenta palabras y caracteres de una tarea, un artículo o una publicación con límite de texto.', 'Counts the words and characters of homework, an article or a post with a text limit.'],
    [['Pega o escribe el texto.', 'Paste or type the text.'], ['Mira cómo cambia la cuenta mientras escribes.', 'Watch the count change as you type.'], ['Recorta hasta llegar a tu límite.', 'Trim until you reach your limit.']],
    [
      [['¿Por qué Word da otro número?', 'Why does Word give another number?'], ['Cada programa decide qué es una palabra. Aquí, una con guion intermedio cuenta como una sola.', 'Each program decides what a word is. Here, one with a hyphen inside counts as one.']],
      [['¿Los espacios cuentan como caracteres?', 'Do spaces count as characters?'], ['Sí, igual que en la mayoría de los sitios con límite de texto.', 'Yes, as on most sites with a text limit.']],
    ],
  ],
  'F2-07A': [
    ['Pasa nombres de columnas o variables de un estilo a otro, como de "Fecha de alta" a fecha_de_alta o fechaDeAlta.', 'Changes column or variable names from one style to another, such as from "Start date" to start_date or startDate.'],
    [['Escribe un nombre por línea.', 'Type one name per line.'], ['Decide si quitas acentos y ñ.', 'Decide whether to strip accents and ñ.'], ['Copia la columna con el estilo que necesitas.', 'Copy the column with the style you need.']],
    [
      [['¿Qué estilo uso en cada caso?', 'Which style goes where?'], ['snake_case en PostgreSQL y Python, camelCase en JavaScript, PascalCase en clases de C# y kebab-case en direcciones web.', 'snake_case in PostgreSQL and Python, camelCase in JavaScript, PascalCase in C# classes and kebab-case in web addresses.']],
      [['¿Por qué quitar los acentos?', 'Why strip the accents?'], ['Algunos sistemas los rechazan u obligan a escribir los nombres entre comillas.', 'Some systems reject them or force you to write the names in quotes.']],
    ],
  ],
  'F2-08A': [
    ['Recorre un JSON grande abriendo y cerrando niveles, para entender su estructura o encontrar un dato sin perderse entre llaves.', 'Browse a large JSON by opening and closing levels, to understand its structure or find a value without getting lost among braces.'],
    [['Pega el JSON.', 'Paste the JSON.'], ['Abre los niveles que te interesan.', 'Open the levels you care about.'], ['Fíjate en el tipo de cada valor.', 'Look at the type of each value.']],
    [
      [['¿Para qué sirve ver el tipo?', 'Why does the type matter?'], ['Un "25" entre comillas es texto y 25 es número. Confundirlos es una causa común de errores.', 'A "25" in quotes is text and 25 is a number. Mixing them up is a common cause of errors.']],
      [['¿Puedo editarlo aquí?', 'Can I edit it here?'], ['Edita el texto de entrada y el árbol se actualiza. Para darle formato usa el "Formateador y Validador JSON".', 'Edit the input text and the tree updates. To format it, use the JSON formatter.']],
    ],
  ],
  'F2-08B': [
    ['Conecta un sistema que entrega XML con otro que pide JSON, o al revés, y avisa cuando algo no puede pasar igual.', 'Connects a system that delivers XML with one that asks for JSON, or the other way round, and warns when something cannot carry over.'],
    [['Elige el sentido.', 'Choose the direction.'], ['Pega el contenido.', 'Paste the content.'], ['Lee las advertencias y copia el resultado.', 'Read the warnings and copy the result.']],
    [
      [['¿Cómo se representan los atributos?', 'How are attributes represented?'], ['Con "@" antes del nombre; el texto del elemento queda en "#text".', 'With "@" before the name; the text of the element goes in "#text".']],
      [['¿Por qué se pierde información?', 'Why is information lost?'], ['XML tiene comentarios, orden y atributos que JSON no tiene, y JSON distingue números y textos, cosa que XML no hace.', 'XML has comments, order and attributes that JSON lacks, and JSON tells numbers from text, which XML does not.']],
    ],
  ],
  'F2-10A': [
    ['Genera interfaces de TypeScript o records de Java desde un JSON de ejemplo, para que tu editor te ayude y detecte errores.', 'Generates TypeScript interfaces or Java records from a sample JSON, so that your editor can help you and catch mistakes.'],
    [['Elige el lenguaje.', 'Choose the language.'], ['Pega el JSON y ponle nombre al tipo principal.', 'Paste the JSON and name the main type.'], ['Copia el código.', 'Copy the code.']],
    [
      [['¿Cómo detecta los campos opcionales?', 'How does it detect optional fields?'], ['Compara los elementos de un arreglo: si un campo falta en alguno, lo marca opcional. Incluye varios ejemplos.', 'It compares the items of an array: if a field is missing in one, it is marked optional. Include several examples.']],
      [['¿Convierte las fechas?', 'Does it convert dates?'], ['En JSON una fecha es texto, y así se declara. Conviértela en tu código.', 'In JSON a date is text, and it is declared as such. Convert it in your code.']],
    ],
  ],
  'F2-10B': [
    ['Escribe la clase o interfaz que corresponde a una tabla, tomando los nombres de sus encabezados y deduciendo los tipos de los datos.', 'Writes the class or interface that matches a table, taking the names from its headers and inferring the types from the data.'],
    [['Pega la tabla con encabezados y varias filas.', 'Paste the table with headers and several rows.'], ['Elige C#, Java o TypeScript.', 'Choose C#, Java or TypeScript.'], ['Revisa los tipos y copia.', 'Check the types and copy.']],
    [
      [['¿Cuántas filas conviene pegar?', 'How many rows should I paste?'], ['Las suficientes para mostrar los casos raros: vacíos, decimales y valores largos.', 'Enough to show the unusual cases: empty values, decimals and long values.']],
      [['¿Y si un nombre lleva espacios?', 'What if a name has spaces?'], ['Se convierte en un nombre válido para el lenguaje que elegiste.', 'It becomes a valid name for the language you chose.']],
    ],
  ],
  'F2-14A': [
    ['Prepara un texto con comillas, saltos o símbolos para pegarlo dentro de código, una consulta o un enlace sin que lo rompa.', 'Prepares text with quotes, breaks or symbols to paste it inside code, a query or a link without breaking it.'],
    [['Elige escapar o restaurar.', 'Choose escape or restore.'], ['Selecciona dónde lo vas a usar.', 'Pick where you will use it.'], ['Pega el texto y copia el resultado.', 'Paste the text and copy the result.']],
    [
      [['¿Basta para evitar inyección SQL?', 'Is it enough to prevent SQL injection?'], ['No. En un programa usa siempre parámetros. Esto sirve para consultas que escribes a mano.', 'No. In a program always use parameters. This is for queries you write by hand.']],
      [['¿Qué es %20 en un enlace?', 'What is %20 in a link?'], ['Un espacio. Elige URL y "Restaurar" para leer el enlace normal.', 'A space. Choose URL and "Restore" to read the link normally.']],
    ],
  ],
  'F2-14B': [
    ['Reduce el peso de HTML, CSS, JavaScript o JSON quitando espacios y comentarios, para que una página cargue más rápido.', 'Reduces the size of HTML, CSS, JavaScript or JSON by removing spaces and comments, so that a page loads faster.'],
    [['Elige el lenguaje.', 'Choose the language.'], ['Pega el código y ejecuta.', 'Paste the code and run it.'], ['Copia el resultado y guarda aparte el original.', 'Copy the result and keep the original separately.']],
    [
      [['¿Cambia lo que hace mi código?', 'Does it change what my code does?'], ['No debería. Pruébalo de todos modos antes de publicarlo.', 'It should not. Test it anyway before publishing.']],
      [['¿Puedo volver al original?', 'Can I get back to the original?'], ['Los espacios sí, con un formateador, pero los comentarios se pierden. Conserva siempre tu archivo.', 'The spaces, yes, with a formatter, but comments are lost. Always keep your file.']],
    ],
  ],
  'F3-07A': [
    ['Oculta datos personales antes de mandar un registro a soporte, publicar una duda o pegar un texto en otro servicio.', 'Hides personal data before you send a log to support, post a question or paste text into another service.'],
    [['Pega el texto.', 'Paste the text.'], ['Marca qué ocultar y agrega nombres o campos propios.', 'Tick what to hide and add names or fields of your own.'], ['Lee el resultado completo antes de compartirlo.', 'Read the whole result before sharing it.']],
    [
      [['¿Encuentra todo?', 'Does it find everything?'], ['No se puede garantizar. Reconoce formatos, pero no sabe que "Laura del segundo piso" es una persona. Agrégalo en "Textos exactos por ocultar".', 'That cannot be guaranteed. It recognizes formats, but does not know that "Laura from the second floor" is a person. Add it in "Exact texts to hide".']],
      [['¿Para qué numerar los reemplazos?', 'Why number the replacements?'], ['Para seguir un caso: el mismo correo siempre será [EMAIL_1] y se entiende que es la misma persona.', 'To follow a case: the same email is always [EMAIL_1], so it is clear that it is the same person.']],
    ],
  ],
  'F3-11': [
    ['Une varias herramientas en un solo proceso, como limpiar, quitar repetidos y ordenar, y repítelo cada semana sin copiar y pegar entre pantallas.', 'Joins several tools into one process, such as cleaning, removing repeats and sorting, and repeat it every week without copying between screens.'],
    [['Agrega los pasos en orden.', 'Add the steps in order.'], ['Pega un texto y mira el resultado de cada paso.', 'Paste some text and look at the result of each step.'], ['Guarda la receta para volver a usarla.', 'Save the recipe to use it again.']],
    [
      [['¿La receta guarda mis datos?', 'Does the recipe store my data?'], ['No. Solo contiene los pasos y sus opciones, así que puedes compartirla.', 'No. It only holds the steps and their options, so you can share it.']],
      [['El resultado no es el que esperaba, ¿cómo lo arreglo?', 'The result is not what I expected. How do I fix it?'], ['Busca el primer paso cuyo resultado se vea mal. Muchas veces basta con cambiar el orden.', 'Look for the first step whose result looks wrong. Often it is enough to change the order.']],
    ],
  ],
  'F3-12': [
    ['Cuando recibes un texto y no sabes qué es, reconoce si se trata de JSON, XML, una tabla, Base64 o una fecha, y te lleva a la herramienta adecuada.', 'When you receive some text and do not know what it is, this recognizes JSON, XML, a table, Base64 or a date, and takes you to the right tool.'],
    [['Pega el texto.', 'Paste the text.'], ['Lee qué formato parece ser.', 'Read which format it seems to be.'], ['Abre una de las herramientas sugeridas.', 'Open one of the suggested tools.']],
    [
      [['¿Y si se equivoca?', 'What if it is wrong?'], ['Elige el formato en "Tratar como" y verás las herramientas de ese tipo.', 'Choose the format in "Treat as" and you will see the tools for that type.']],
      [['¿Por qué un texto corto es difícil?', 'Why is short text difficult?'], ['"1234" puede ser un número, una fecha o un código. Entre más texto pegues, mejor lo reconoce.', '"1234" may be a number, a date or a code. The more text you paste, the better it recognizes it.']],
    ],
  ],
  'F3-13': [
    ['Escribe una prueba una sola vez y crea un caso por cada fila de datos, por ejemplo para revisar un formulario con diez entradas distintas.', 'Write a test once and create a case for every row of data, for example to check a form with ten different inputs.'],
    [['Describe condiciones, pasos y resultado esperado.', 'Describe the conditions, steps and expected result.'], ['Pega los datos y usa {columna} donde deba ir cada valor.', 'Paste the data and use {column} where each value goes.'], ['Elige el formato y copia.', 'Choose the format and copy.']],
    [
      [['¿Qué es Gherkin?', 'What is Gherkin?'], ['Una forma de escribir pruebas con Dado, Cuando y Entonces, que leen herramientas como Cucumber.', 'A way to write tests with Given, When and Then, read by tools such as Cucumber.']],
      [['¿Qué datos conviene probar?', 'Which data should I test?'], ['Además de los normales: vacíos, el mínimo, el máximo y uno que deba rechazarse.', 'Besides the normal ones: empty, the minimum, the maximum and one that must be rejected.']],
    ],
  ],
  'F3-14': [
    ['Llena un formulario y obtén una historia de usuario, un reporte de incidente o unas notas de versión con el mismo orden siempre.', 'Fill in a form and get a user story, an incident report or release notes, always in the same order.'],
    [['Elige el documento.', 'Choose the document.'], ['Llena los campos que tengas.', 'Fill in the fields you have.'], ['Copia el texto en Markdown o simple.', 'Copy the text as Markdown or plain text.']],
    [
      [['¿Qué debe llevar un reporte de incidente?', 'What should an incident report contain?'], ['Qué falló, a quién afectó, cuánto duró, la causa y qué se hará para que no se repita. Sin buscar culpables.', 'What failed, whom it affected, how long it lasted, the cause and what will be done to prevent it. Without looking for someone to blame.']],
      [['¿Inventa texto por mí?', 'Does it write text for me?'], ['No. Solo ordena lo que escribes.', 'No. It only arranges what you write.']],
    ],
  ],
  'F3-16B': [
    ['Prepara una lista de verificación para publicar una versión, atender un incidente o cualquier tarea que no quieras hacer de memoria.', 'Prepares a checklist for releasing a version, handling an incident or any task you do not want to do from memory.'],
    [['Elige una plantilla o empieza vacía.', 'Choose a template or start empty.'], ['Agrega o quita puntos.', 'Add or remove items.'], ['Marca lo hecho y exporta la lista.', 'Mark what is done and export the list.']],
    [
      [['¿Se guarda mi avance?', 'Is my progress saved?'], ['No, desaparece al cerrar la página. Expórtala para conservarla.', 'No, it disappears when you close the page. Export it to keep it.']],
      [['¿Cómo divido la lista en partes?', 'How do I split the list into parts?'], ['Empieza un renglón con "# " para crear una sección.', 'Start a line with "# " to create a section.']],
    ],
  ],
  'F3-17A': [
    ['Escribe notas, instrucciones o documentación con formato sencillo, míralas al momento y descárgalas como página web.', 'Write notes, instructions or documentation with simple formatting, see them at once and download them as a web page.'],
    [['Escribe el texto en Markdown.', 'Write the text in Markdown.'], ['Revisa la vista previa.', 'Check the preview.'], ['Descarga el HTML o copia el texto.', 'Download the HTML or copy the text.']],
    [
      [['¿Cómo pongo negritas y enlaces?', 'How do I write bold text and links?'], ['**negrita** y [texto](https://ejemplo.com).', '**bold** and [text](https://example.com).']],
      [['¿Puedo guardarlo como PDF?', 'Can I save it as a PDF?'], ['Sí: copia el texto en "Texto, Markdown o HTML a PDF".', 'Yes: copy the text into the text, Markdown or HTML to PDF tool.']],
    ],
  ],
  'F3-17B': [
    ['Dibuja un diagrama de flujo escribiendo conexiones como "Pedido -> Pago", sin acomodar cajas ni flechas a mano.', 'Draws a flowchart from connections such as "Order -> Payment", without arranging boxes and arrows by hand.'],
    [['Escribe una conexión por línea.', 'Type one connection per line.'], ['Elige la dirección y la forma de cada caja.', 'Choose the direction and the shape of each box.'], ['Descarga la imagen SVG o PNG.', 'Download the SVG or PNG picture.']],
    [
      [['¿Cómo dibujo una decisión?', 'How do I draw a decision?'], ['Escribe el texto entre llaves, como A {¿Hay existencias?}, y saca dos flechas con etiqueta "sí" y "no".', 'Write the text in braces, such as A {In stock?}, and draw two arrows labelled "yes" and "no".']],
      [['¿SVG o PNG?', 'SVG or PNG?'], ['SVG no pierde nitidez al agrandarse. PNG se puede pegar en casi cualquier programa.', 'SVG stays sharp when enlarged. PNG can be pasted into almost any program.']],
    ],
  ],
};
