import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F1-11': [
    ['Base64 escribe cualquier archivo usando solo letras y números. Se usa para incluir imágenes en una página web, enviar archivos por una API o leer datos que llegaron codificados.', 'Base64 writes any file using only letters and numbers. It is used to embed pictures in a web page, send files through an API or read data that arrived encoded.'],
    [['Elige codificar o decodificar.', 'Choose encode or decode.'], ['Escribe el texto o arrastra un archivo.', 'Type the text or drag in a file.'], ['Copia el resultado o descarga el archivo recuperado.', 'Copy the result or download the recovered file.']],
    [
      [['¿Es una forma de cifrar?', 'Is it a form of encryption?'], ['No. Cualquiera puede decodificarlo sin contraseña. Para proteger un archivo usa el "Cifrador de archivos".', 'No. Anyone can decode it without a password. To protect a file, use the file encryption tool.']],
      [['¿Cuándo uso la variante URL-safe?', 'When do I use the URL-safe variant?'], ['Cuando el código irá en un enlace o en un nombre de archivo, porque cambia + y / por - y _.', 'When the code goes in a link or a file name, because it replaces + and / with - and _.']],
    ],
  ],
  'F1-13': [
    ['Crea identificadores que no se repiten, para registros de base de datos, pruebas o nombres de archivo, uno solo o miles a la vez.', 'Creates identifiers that do not repeat, for database records, tests or file names, one or thousands at a time.'],
    [['Escribe cuántos necesitas.', 'Type how many you need.'], ['Elige el formato: con guiones, sin ellos, entre llaves o con comillas SQL.', 'Choose the format: with hyphens, without them, in braces or with SQL quotes.'], ['Copia la lista o genera otra.', 'Copy the list or generate another.']],
    [
      [['¿GUID y UUID son lo mismo?', 'Are GUID and UUID the same?'], ['Sí. GUID es el nombre que usa Microsoft para el mismo tipo de identificador.', 'Yes. GUID is the name Microsoft uses for the same kind of identifier.']],
      [['¿De verdad nunca se repiten?', 'Do they really never repeat?'], ['La versión 4 tiene 122 bits al azar. Una repetición es posible en teoría, pero tan improbable que se descarta.', 'Version 4 has 122 random bits. A repeat is possible in theory, but so unlikely that it is ruled out.']],
    ],
  ],
  'F1-14': [
    ['Crea contraseñas que nadie puede adivinar porque no salen de nombres ni fechas, sino del generador seguro de tu navegador.', 'Creates passwords nobody can guess, because they come from the secure generator of your browser and not from names or dates.'],
    [['Elige la longitud; 16 o más es una buena medida.', 'Choose the length; 16 or more is a good measure.'], ['Marca los tipos de caracteres que acepta el sitio.', 'Tick the kinds of characters the site accepts.'], ['Genera, copia y guárdala en tu administrador de contraseñas.', 'Generate, copy and save it in your password manager.']],
    [
      [['¿Largo o símbolos?', 'Length or symbols?'], ['Pesa más el largo. Una de 20 letras al azar resiste mejor que una de 8 con símbolos.', 'Length matters more. One with 20 random letters holds up better than one of 8 with symbols.']],
      [['¿Ustedes pueden ver mi contraseña?', 'Can you see my password?'], ['No. Se crea en tu equipo y no se envía ni se guarda. Si cierras la página sin copiarla, se pierde.', 'No. It is created on your device and is neither sent nor stored. If you close the page without copying it, it is lost.']],
    ],
  ],
  'F2-12': [
    ['Muestra qué contiene un token de sesión, quién lo emitió y si ya venció, cuando una aplicación rechaza el acceso y no sabes por qué.', 'Shows what a session token contains, who issued it and whether it has expired, when an application denies access and you do not know why.'],
    [['Pega el token completo, con sus tres partes.', 'Paste the whole token, with its three parts.'], ['Lee el encabezado y el contenido.', 'Read the header and the content.'], ['Revisa la vigencia con la hora actual o con otra fecha.', 'Check whether it is valid now or on another date.']],
    [
      [['¿Comprueba que el token sea auténtico?', 'Does it check that the token is genuine?'], ['No verifica la firma, para no pedirte la clave. Un token puede leerse bien y aun así ser falso.', 'It does not verify the signature, so as not to ask you for the key. A token can be readable and still be false.']],
      [['¿Es seguro pegarlo aquí?', 'Is it safe to paste it here?'], ['No sale de tu navegador. Aun así, trata un token vigente como una contraseña y no lo mandes por mensaje.', 'It does not leave your browser. Even so, treat a valid token like a password and do not send it in a message.']],
    ],
  ],
  'F2-21': [
    ['Comprueba que una descarga llegó completa y sin cambios: calcula la huella del archivo y la compara con la que publica su autor.', 'Checks that a download arrived complete and unchanged: it works out the fingerprint of the file and compares it with the one its author publishes.'],
    [['Elige el algoritmo que indica el sitio, casi siempre SHA-256.', 'Choose the algorithm the site mentions, almost always SHA-256.'], ['Pega el valor esperado.', 'Paste the expected value.'], ['Elige el archivo y ejecuta.', 'Choose the file and run it.']],
    [
      [['No coincide, ¿qué significa?', 'It does not match. What does that mean?'], ['El archivo es distinto al publicado: quizá la descarga se cortó, es otra versión o alguien lo alteró. No lo abras y descárgalo de nuevo.', 'The file differs from the published one: the download may have been cut short, it may be another version or someone altered it. Do not open it; download it again.']],
      [['¿Uso MD5?', 'Should I use MD5?'], ['Solo si es el único valor publicado. Detecta daños accidentales, pero se puede falsificar.', 'Only if it is the only value published. It detects accidental damage, but it can be forged.']],
    ],
  ],
  'F2-22A': [
    ['Señala por qué una contraseña es débil: si es corta, usa palabras comunes, fechas o secuencias del teclado.', 'Points out why a password is weak: whether it is short or uses common words, dates or keyboard sequences.'],
    [['Escribe una contraseña parecida a la tuya.', 'Type a password similar to yours.'], ['Lee la puntuación y sus debilidades.', 'Read the score and its weaknesses.'], ['Cambia lo que se indica y vuelve a probar.', 'Change what it points out and try again.']],
    [
      [['¿Una puntuación alta la hace segura?', 'Does a high score make it safe?'], ['Ayuda, pero si la usas en varios sitios y uno se filtra, quedan expuestos todos. Usa una distinta en cada uno.', 'It helps, but if you use it on several sites and one leaks, all of them are exposed. Use a different one for each.']],
      [['¿Sabe si mi contraseña ya se filtró?', 'Does it know whether my password has leaked?'], ['No. Para saberlo habría que consultar un servicio externo, y aquí nada se envía.', 'No. That would require asking an external service, and nothing is sent from here.']],
    ],
  ],
  'F2-22B': [
    ['Genera claves para configurar una API, firmar solicitudes (HMAC) o cifrar datos, con el tamaño exacto que pide cada algoritmo.', 'Generates keys to set up an API, sign requests (HMAC) or encrypt data, in the exact size each algorithm needs.'],
    [['Elige el tamaño en bits.', 'Choose the size in bits.'], ['Selecciona hexadecimal, Base64 o Base64URL.', 'Pick hexadecimal, Base64 or Base64URL.'], ['Ejecuta y guarda la clave en un lugar seguro.', 'Run it and store the key in a safe place.']],
    [
      [['¿Qué tamaño necesito?', 'Which size do I need?'], ['256 bits sirve para AES-256 y HMAC-SHA256. Usa 512 para HMAC-SHA512.', '256 bits suits AES-256 and HMAC-SHA256. Use 512 for HMAC-SHA512.']],
      [['¿En qué se diferencia de una contraseña?', 'How is it different from a password?'], ['Una clave la usa un programa y no hay que recordarla. Guárdala en variables de entorno o en un gestor de secretos, nunca en el código.', 'A key is used by a program and does not need to be remembered. Keep it in environment variables or a secrets manager, never in the code.']],
    ],
  ],
  'F3-05': [
    ['Lee un certificado digital y muestra cuándo vence, quién lo emitió y para qué nombres sirve, sin instalar programas ni escribir comandos.', 'Reads a digital certificate and shows when it expires, who issued it and which names it covers, without installing programs or typing commands.'],
    [['Pega el texto PEM o elige el archivo.', 'Paste the PEM text or choose the file.'], ['Revisa la vigencia y los nombres.', 'Check the validity and the names.'], ['Copia la huella si necesitas compararla.', 'Copy the fingerprint if you need to compare it.']],
    [
      [['¿Debo subir la llave privada?', 'Should I include the private key?'], ['Nunca. No hace falta para leer el certificado y no debes pegarla en ninguna página.', 'Never. It is not needed to read the certificate and you should not paste it into any page.']],
      [['¿Qué es PEM y qué es DER?', 'What are PEM and DER?'], ['El mismo certificado guardado como texto, que empieza con BEGIN CERTIFICATE, o en binario. Se aceptan los dos.', 'The same certificate stored as text, starting with BEGIN CERTIFICATE, or in binary. Both are accepted.']],
    ],
  ],
  'F3-08': [
    ['Protege cualquier archivo con contraseña antes de subirlo a la nube, guardarlo en una memoria USB o enviarlo. Sin la clave, su contenido no se puede leer.', 'Protects any file with a password before uploading it to the cloud, saving it on a USB stick or sending it. Without the password, its content cannot be read.'],
    [['Elige cifrar o descifrar.', 'Choose encrypt or decrypt.'], ['Escribe una contraseña larga y repítela.', 'Type a long password and repeat it.'], ['Elige el archivo, ejecuta y descarga el resultado.', 'Choose the file, run it and download the result.']],
    [
      [['¿Quien lo reciba necesita esta página?', 'Does the person who receives it need this page?'], ['Sí, para descifrarlo, además de la contraseña. Si es un PDF, es más práctico ponerle contraseña con "Contraseña en PDF".', 'Yes, to decrypt it, along with the password. For a PDF it is more practical to use the PDF password tool.']],
      [['¿Qué pasa si olvido la contraseña?', 'What if I forget the password?'], ['El archivo no se puede recuperar. Haz una prueba de descifrado antes de borrar el original.', 'The file cannot be recovered. Try decrypting it before you delete the original.']],
    ],
  ],
};
