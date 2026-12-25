import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F1-18': [
    ['Escribe por ti comandos de Windows para revisar la red, buscar archivos o copiar carpetas, y explica para qué sirve cada parte.', 'Writes Windows commands for you to check the network, find files or copy folders, and explains what each part does.'],
    [['Elige PowerShell o CMD.', 'Choose PowerShell or CMD.'], ['Selecciona la operación y llena sus datos.', 'Pick the operation and fill in its details.'], ['Lee la explicación, copia el comando y ejecútalo en tu consola.', 'Read the explanation, copy the command and run it in your console.']],
    [
      [['¿La página ejecuta el comando?', 'Does the page run the command?'], ['No puede hacerlo. Solo crea el texto; tú decides si lo usas.', 'It cannot. It only creates the text; you decide whether to use it.']],
      [['¿PowerShell o CMD?', 'PowerShell or CMD?'], ['PowerShell es más completo. CMD sirve en equipos antiguos o dentro de archivos .bat.', 'PowerShell is more complete. CMD is useful on old computers or inside .bat files.']],
    ],
  ],
  'F1-19': [
    ['Encuentra lo importante en un registro de miles de líneas: cuántos errores hay, de dónde vienen y qué mensajes se repiten.', 'Finds what matters in a log of thousands of lines: how many errors there are, where they come from and which messages repeat.'],
    [['Pega el log o carga el archivo.', 'Paste the log or load the file.'], ['Filtra por nivel, origen o texto.', 'Filter by level, source or text.'], ['Revisa los patrones más frecuentes y exporta lo que necesites.', 'Check the most frequent patterns and export what you need.']],
    [
      [['¿Qué formatos entiende?', 'Which formats does it understand?'], ['Líneas con fecha ISO, JSON por línea, Syslog y registros de acceso HTTP. Lo que no reconoce se conserva aparte.', 'Lines with ISO dates, JSON lines, Syslog and HTTP access logs. What it does not recognize is kept separately.']],
      [['¿Me dice la causa del error?', 'Does it tell me the cause of the error?'], ['No, agrupa y cuenta. Para causas posibles pega el mensaje en el "Analizador de errores".', 'No, it groups and counts. For possible causes, paste the message into the error analyzer.']],
    ],
  ],
  'F2-13': [
    ['Programa tareas automáticas sin memorizar los asteriscos de cron, y muestra las próximas fechas para confirmar que quedó como querías.', 'Schedules automatic tasks without memorizing the asterisks of cron, and shows the next dates to confirm it does what you wanted.'],
    [['Elige Unix o Quartz.', 'Choose Unix or Quartz.'], ['Selecciona la frecuencia, o pega una expresión para revisarla.', 'Pick the frequency, or paste an expression to check it.'], ['Comprueba las próximas ejecuciones en tu zona horaria.', 'Check the next runs in your time zone.']],
    [
      [['¿Qué diferencia hay entre Unix y Quartz?', 'What is the difference between Unix and Quartz?'], ['Quartz agrega los segundos al inicio y, a veces, el año al final. Una expresión de uno no sirve tal cual en el otro.', 'Quartz adds seconds at the start and sometimes the year at the end. An expression for one does not work as is in the other.']],
      [['Mi tarea corre a otra hora, ¿por qué?', 'My task runs at another time. Why?'], ['Muchos servidores usan UTC. Revisa la zona horaria del servidor y elige la misma aquí.', 'Many servers use UTC. Check the time zone of the server and choose the same one here.']],
    ],
  ],
  'F2-15': [
    ['Arma una petición cURL para probar una API con las comillas que necesita cada consola, que es donde suelen fallar los ejemplos copiados.', 'Builds a cURL request to test an API with the quotes each console needs, which is where copied examples usually fail.'],
    [['Elige tu consola y el método.', 'Choose your console and the method.'], ['Escribe la dirección, los encabezados y el cuerpo.', 'Type the address, the headers and the body.'], ['Copia el comando y ejecútalo.', 'Copy the command and run it.']],
    [
      [['¿Por qué falla el JSON en Windows?', 'Why does JSON fail on Windows?'], ['CMD y PowerShell tratan las comillas de otra manera que Bash. Elige la consola correcta y se escaparán bien.', 'CMD and PowerShell treat quotes differently from Bash. Choose the right console and they will be escaped properly.']],
      [['¿Pongo mi clave de API?', 'Should I type my API key?'], ['Mejor una de prueba: el comando queda guardado en el historial de tu consola.', 'Better a test one: the command stays in the history of your console.']],
    ],
  ],
  'F2-16A': [
    ['Calcula el rango, la máscara y las direcciones disponibles de una red, y la divide en partes iguales para oficinas, equipos o servicios.', 'Works out the range, mask and available addresses of a network, and splits it into equal parts for offices, devices or services.'],
    [['Escribe la red, como 192.168.10.0/24.', 'Type the network, such as 192.168.10.0/24.'], ['Si quieres dividirla, escribe el prefijo nuevo.', 'To split it, type the new prefix.'], ['Copia los rangos.', 'Copy the ranges.']],
    [
      [['¿Qué significa /24?', 'What does /24 mean?'], ['Que los primeros 24 bits identifican la red. Quedan 256 direcciones, de las que se usan 254.', 'That the first 24 bits identify the network. 256 addresses remain, of which 254 can be used.']],
      [['¿Por qué se pierden dos direcciones?', 'Why are two addresses lost?'], ['En IPv4 la primera nombra a la red y la última se usa para enviar a todos los equipos.', 'In IPv4 the first one names the network and the last one is used to send to every device.']],
    ],
  ],
  'F2-16B': [
    ['Cada equipo de red escribe la dirección MAC a su modo. Aquí conviertes muchas a la vez entre dos puntos, guiones, puntos o sin separadores.', 'Each network device writes MAC addresses in its own way. Here you convert many at once between colons, hyphens, dots or no separators.'],
    [['Pega las direcciones, una por línea.', 'Paste the addresses, one per line.'], ['Busca el formato que pide tu equipo.', 'Find the format your device needs.'], ['Cópialas.', 'Copy them.']],
    [
      [['¿Qué es una MAC administrada localmente?', 'What is a locally administered MAC?'], ['Una que no puso el fabricante. Los celulares la usan para cambiar de identidad en cada Wi-Fi y dificultar el rastreo.', 'One not set by the manufacturer. Phones use them to change identity on each Wi-Fi network and make tracking harder.']],
      [['¿Dónde veo la MAC de mi equipo?', 'Where do I find the MAC of my device?'], ['En Windows, con el comando "getmac" o en las propiedades de la red.', 'On Windows, with the "getmac" command or in the properties of the network.']],
    ],
  ],
  'F2-16C': [
    ['Consulta qué servicio usa un puerto, o qué puerto usa un servicio, al configurar un cortafuegos o revisar una conexión.', 'Look up which service uses a port, or which port a service uses, when setting up a firewall or checking a connection.'],
    [['Escribe el número o el nombre del servicio.', 'Type the number or the name of the service.'], ['Lee el protocolo y la descripción.', 'Read the protocol and the description.'], ['Compara con lo que tienes abierto.', 'Compare it with what you have open.']],
    [
      [['¿TCP o UDP?', 'TCP or UDP?'], ['TCP confirma que cada dato llegó y se usa en páginas y correo. UDP es más rápido y se usa en llamadas, juegos y DNS.', 'TCP confirms that data arrived and is used for pages and email. UDP is faster and is used for calls, games and DNS.']],
      [['¿Un puerto conocido siempre es ese servicio?', 'Is a well-known port always that service?'], ['No, es una costumbre. Cualquier programa puede usar otro puerto; compruébalo en el equipo.', 'No, it is a convention. Any program can use another port; check on the device.']],
    ],
  ],
  'F2-17A': [
    ['Explica qué quiere decir un error como 403, 404 o 502 y qué conviene revisar primero.', 'Explains what an error such as 403, 404 or 502 means and what to check first.'],
    [['Escribe el código o una palabra.', 'Type the code or a word.'], ['Usa 4xx o 5xx para ver una familia completa.', 'Use 4xx or 5xx to see a whole family.'], ['Sigue lo que se sugiere revisar.', 'Follow what it suggests checking.']],
    [
      [['¿Qué diferencia hay entre 4xx y 5xx?', 'What is the difference between 4xx and 5xx?'], ['4xx indica un problema en la petición, como una dirección mal escrita. 5xx indica que falló el servidor.', '4xx points to a problem in the request, such as a mistyped address. 5xx means that the server failed.']],
      [['¿401 y 403 son lo mismo?', 'Are 401 and 403 the same?'], ['No. Con 401 falta identificarse; con 403 ya se sabe quién eres, pero no tienes permiso.', 'No. With 401 you need to identify yourself; with 403 it is known who you are, but you do not have permission.']],
    ],
  ],
  'F2-17B': [
    ['Reúne comandos de mantenimiento de Windows, sobre todo copias con Robocopy, con advertencias en los que pueden borrar archivos.', 'Gathers Windows maintenance commands, mainly Robocopy copies, with warnings on those that can delete files.'],
    [['Elige el comando.', 'Choose the command.'], ['Escribe carpetas, servicio o equipo.', 'Type the folders, service or computer.'], ['Lee la advertencia y pruébalo primero en modo simulado.', 'Read the warning and try it in simulation mode first.']],
    [
      [['¿Qué hace una copia espejo?', 'What does a mirror copy do?'], ['Deja el destino idéntico al origen, así que borra del destino lo que ya no existe en el origen. Por eso sale simulada.', 'It makes the destination identical to the source, so it deletes what no longer exists in the source. That is why it comes out as a simulation.']],
      [['¿Cómo quito la simulación?', 'How do I turn off the simulation?'], ['Borra /L del comando cuando la lista de cambios sea la que esperas.', 'Delete /L from the command once the list of changes is what you expect.']],
    ],
  ],
  'F2-20A': [
    ['Pone nombres ordenados a fotos del viaje, facturas o tareas: numera, cambia palabras y unifica mayúsculas en muchos archivos a la vez.', 'Gives tidy names to holiday photos, invoices or homework: it numbers, replaces words and unifies capitals in many files at once.'],
    [['Elige los archivos.', 'Choose the files.'], ['Escribe la plantilla, como "viaje-{n:3}".', 'Type the template, such as "trip-{n:3}".'], ['Revisa la vista previa y descarga las copias en un ZIP.', 'Check the preview and download the copies in a ZIP.']],
    [
      [['¿Cambia mis archivos originales?', 'Does it change my original files?'], ['No. Un navegador no puede renombrarlos en tu disco; recibes copias con el nombre nuevo.', 'No. A browser cannot rename them on your disk; you get copies with the new name.']],
      [['¿Para qué sirve {n:3}?', 'What is {n:3} for?'], ['Para escribir 001, 002, 010. Así las carpetas los muestran en el orden correcto.', 'To write 001, 002, 010. That way folders show them in the right order.']],
    ],
  ],
  'F2-20B': [
    ['Comprueba si dos archivos son exactamente iguales, aunque tengan distinto nombre o fecha, antes de borrar una copia.', 'Checks whether two files are exactly the same, even if their name or date differ, before you delete a copy.'],
    [['Elige el primer archivo.', 'Choose the first file.'], ['Elige el segundo.', 'Choose the second one.'], ['Lee si son idénticos o dónde empieza la diferencia.', 'Read whether they are identical or where the difference starts.']],
    [
      [['Se ven iguales, pero dice que no, ¿por qué?', 'They look the same, but it says they are not. Why?'], ['Un programa puede guardar la fecha o datos ocultos al volver a grabar. El contenido visible es igual, el archivo no.', 'A program may store the date or hidden data when saving again. The visible content is the same, the file is not.']],
      [['¿Cómo veo qué texto cambió?', 'How do I see which text changed?'], ['Para documentos usa el "Comparador de documentos"; para texto, el "Comparador de textos".', 'For documents use the document comparison tool; for text, the text comparison tool.']],
    ],
  ],
  'F2-20C': [
    ['Una foto puede guardar el lugar y la hora en que se tomó, y un documento, el nombre de su autor. Aquí ves esos datos antes de publicarlo.', 'A photo may store where and when it was taken, and a document, the name of its author. Here you see that data before you publish it.'],
    [['Elige fotos, PDF o archivos de Office.', 'Choose photos, PDFs or Office files.'], ['Lee los datos que contiene cada uno.', 'Read the data each one contains.'], ['Decide si conviene compartirlo así.', 'Decide whether to share it as it is.']],
    [
      [['¿Cómo quito la ubicación de una foto?', 'How do I remove the location from a photo?'], ['Pásala por el conversor de imágenes y vuelve a revisarla aquí: la copia nueva se dibuja desde cero y no lleva los datos de la cámara.', 'Run it through the image converter and check it here again: the new copy is drawn from scratch and does not carry the camera data.']],
      [['¿Por qué mi foto no muestra nada?', 'Why does my photo show nothing?'], ['Las redes sociales y la mensajería suelen borrar esos datos al enviarla.', 'Social networks and messaging apps usually remove that data when sending it.']],
    ],
  ],
  'F2-27': [
    ['Pon la página en tu escritorio o en la pantalla del celular y úsala como una aplicación, incluso cuando no tengas internet.', 'Put the page on your desktop or phone screen and use it like an app, even when you have no internet.'],
    [['Espera a que la página diga que la copia está lista.', 'Wait until the page says that the copy is ready.'], ['Presiona instalar, o usa "Agregar a pantalla de inicio" en el menú de tu navegador.', 'Press install, or use "Add to home screen" in the menu of your browser.'], ['Ábrela desde su icono.', 'Open it from its icon.']],
    [
      [['¿Cuánto espacio ocupa?', 'How much space does it take?'], ['Menos de 20 megabytes. Es una copia de la página; no incluye tus archivos.', 'Less than 20 megabytes. It is a copy of the page; it does not include your files.']],
      [['¿Cómo la quito?', 'How do I remove it?'], ['Bórrala como cualquier aplicación, y elimina la copia guardada desde esta misma pantalla.', 'Delete it like any app, and remove the stored copy from this same screen.']],
    ],
  ],
  'F3-01': [
    ['Muestra la dirección con la que te ven los sitios de internet. Hace falta para configurar un acceso remoto o pedir que autoricen tu conexión.', 'Shows the address by which websites see you. You need it to set up remote access or to have your connection authorized.'],
    [['Presiona Ejecutar.', 'Press Run.'], ['Copia la dirección.', 'Copy the address.'], ['Repite la consulta si cambias de red.', 'Repeat it if you change networks.']],
    [
      [['¿Por qué no es la misma que veo en mi equipo?', 'Why is it not the one I see on my device?'], ['Tu equipo tiene una dirección privada, como 192.168.1.20. El módem sale a internet con otra, compartida por toda la casa.', 'Your device has a private address, such as 192.168.1.20. The modem goes out to the internet with another one, shared by the whole home.']],
      [['¿Cambia con el tiempo?', 'Does it change over time?'], ['En la mayoría de los hogares sí, por ejemplo al reiniciar el módem.', 'In most homes it does, for example when the modem restarts.']],
    ],
  ],
  'F3-02': [
    ['Consulta a dónde apunta un dominio, qué servidores reciben su correo o si ya se ve un registro que acabas de cambiar.', 'Look up where a domain points, which servers receive its email or whether a record you just changed is already visible.'],
    [['Escribe el dominio sin https://.', 'Type the domain without https://.'], ['Elige el tipo de registro.', 'Choose the type of record.'], ['Ejecuta y lee los valores.', 'Run it and read the values.']],
    [
      [['Cambié un registro y no aparece, ¿por qué?', 'I changed a record and it does not show. Why?'], ['Los servidores guardan la respuesta anterior por un tiempo. Suele tardar de minutos a unas horas.', 'Servers keep the previous answer for a while. It usually takes from minutes to a few hours.']],
      [['¿Qué registro reviso si falla el correo?', 'Which record do I check if email fails?'], ['MX para saber quién lo recibe y TXT para SPF y DKIM, que evitan que llegue como no deseado.', 'MX to see who receives it and TXT for SPF and DKIM, which keep it from being treated as spam.']],
    ],
  ],
  'F3-03': [
    ['Averigua si un sitio está caído para todos o solo falla en tu conexión, porque la prueba se hace desde nuestro servidor.', 'Find out whether a site is down for everyone or only fails on your connection, because the test runs from our server.'],
    [['Escribe la dirección.', 'Type the address.'], ['Presiona Ejecutar.', 'Press Run.'], ['Lee el código y el tiempo de respuesta.', 'Read the code and the response time.']],
    [
      [['Aquí responde y a mí no me abre, ¿qué hago?', 'It responds here but does not open for me. What can I do?'], ['Prueba otra red u otro navegador; el problema puede ser tu conexión, un bloqueo o el DNS.', 'Try another network or browser; the problem may be your connection, a block or the DNS.']],
      [['¿Puedo revisar una página interna?', 'Can I check an internal page?'], ['No. Solo se consultan direcciones públicas, por seguridad.', 'No. Only public addresses are checked, for security.']],
    ],
  ],
  'F3-04': [
    ['Revisa cuándo vence el certificado de un sitio y si los navegadores confiarán en él, antes de que los visitantes vean una advertencia.', 'Checks when the certificate of a site expires and whether browsers will trust it, before visitors see a warning.'],
    [['Escribe el dominio.', 'Type the domain.'], ['Presiona Ejecutar.', 'Press Run.'], ['Revisa la fecha, el emisor y los nombres.', 'Check the date, the issuer and the names.']],
    [
      [['¿Con cuánta anticipación lo renuevo?', 'How early should I renew it?'], ['Unas semanas antes. Si se renueva solo, comprueba que la fecha avance.', 'A few weeks before. If it renews on its own, check that the date moves forward.']],
      [['¿El candado garantiza que el sitio es honesto?', 'Does the padlock guarantee that the site is honest?'], ['No. Solo indica que la conexión está cifrada y que el dominio es el del certificado.', 'No. It only means that the connection is encrypted and that the domain matches the certificate.']],
    ],
  ],
  'F3-07B': [
    ['Quita el ruido de un registro para leerlo o compartirlo: colores de consola, líneas vacías, repeticiones y niveles que no te interesan.', 'Removes the noise from a log to read or share it: console colours, empty lines, repeats and levels you do not care about.'],
    [['Pega el log.', 'Paste the log.'], ['Marca qué quieres quitar.', 'Tick what to remove.'], ['Copia el resultado.', 'Copy the result.']],
    [
      [['¿Qué son los símbolos como [31m?', 'What are symbols like [31m?'], ['Códigos que la consola convierte en colores. Fuera de ella solo estorban y aquí se eliminan.', 'Codes that the console turns into colours. Outside it they only get in the way, and here they are removed.']],
      [['¿Oculta datos personales?', 'Does it hide personal data?'], ['No. Antes de compartirlo pásalo por el "Anonimizador de datos".', 'No. Before sharing it, run it through the data anonymizer.']],
    ],
  ],
  'F3-09': [
    ['Pega un mensaje de error de SQL, IIS, .NET, Windows o Linux y recibe causas probables y pasos para revisarlo, con referencias.', 'Paste an error message from SQL, IIS, .NET, Windows or Linux and get likely causes and steps to check, with references.'],
    [['Pega el mensaje completo.', 'Paste the whole message.'], ['Elige el origen si lo conoces.', 'Choose the source if you know it.'], ['Sigue los pasos en orden.', 'Follow the steps in order.']],
    [
      [['¿Usa inteligencia artificial?', 'Does it use artificial intelligence?'], ['No. Compara el texto con una lista de errores conocidos y siempre da la misma respuesta para el mismo mensaje.', 'No. It compares the text with a list of known errors and always gives the same answer for the same message.']],
      [['No reconoce mi error, ¿qué hago?', 'It does not recognize my error. What can I do?'], ['Pega también las líneas anteriores: el código o número del error suele estar más arriba.', 'Paste the previous lines too: the error code or number is usually further up.']],
    ],
  ],
  'F3-10': [
    ['Llena un formulario y obtén comandos de Bash, PowerShell o CMD para buscar, comprimir, sincronizar o conectarte por SSH, con las comillas correctas.', 'Fill in a form and get Bash, PowerShell or CMD commands to search, compress, synchronize or connect over SSH, with the right quotes.'],
    [['Elige la operación.', 'Choose the operation.'], ['Llena los campos; los opcionales pueden quedar vacíos.', 'Fill in the fields; optional ones can stay empty.'], ['Copia el comando y revísalo antes de ejecutarlo.', 'Copy the command and check it before running it.']],
    [
      [['Mi carpeta tiene espacios, ¿hay problema?', 'My folder has spaces. Is that a problem?'], ['No. Escríbela normal y el comando saldrá con las comillas que necesita.', 'No. Type it normally and the command will come out with the quotes it needs.']],
      [['¿Por qué algunos salen como simulación?', 'Why do some come out as a simulation?'], ['Son los que borran o sincronizan. Así ves qué harían antes de permitirlo.', 'They are the ones that delete or synchronize. That way you see what they would do before allowing it.']],
    ],
  ],
};
