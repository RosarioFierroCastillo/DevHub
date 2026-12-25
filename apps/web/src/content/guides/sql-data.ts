import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F1-01': [
    ['Cuando te mandan una columna de Excel con cientos de claves y necesitas consultarlas, aquí la conviertes en un IN (…) correcto, con comillas donde hacen falta.', 'When someone sends you an Excel column with hundreds of keys to look up, this turns it into a correct IN (…), with quotes where they are needed.'],
    [['Pega los valores.', 'Paste the values.'], ['Elige si son texto o números, y si quieres IN o NOT IN.', 'Choose whether they are text or numbers, and IN or NOT IN.'], ['Escribe la columna si quieres incluirla y copia el resultado.', 'Type the column if you want it included and copy the result.']],
    [
      [['¿Por qué NOT IN no devuelve filas?', 'Why does NOT IN return no rows?'], ['Si la lista contiene NULL, SQL no puede afirmar que un valor sea distinto y descarta todo. La herramienta trata los NULL aparte para evitarlo.', 'If the list contains NULL, SQL cannot say that a value is different and discards everything. The tool handles NULLs separately to avoid this.']],
      [['¿Hay un máximo de valores?', 'Is there a maximum number of values?'], ['Con más de mil conviene una tabla temporal: la consulta se lee mejor y suele ser más rápida.', 'With more than a thousand, a temporary table is better: the query is easier to read and usually faster.']],
    ],
  ],
  'F1-05': [
    ['Carga en una base de datos lo que está en una hoja de cálculo. Reconoce el tipo de cada columna y escribe los INSERT con comillas, fechas y nulos correctos.', 'Loads into a database what sits in a spreadsheet. It recognizes the type of each column and writes the INSERTs with correct quotes, dates and nulls.'],
    [['Pega las celdas o carga el archivo.', 'Paste the cells or load the file.'], ['Escribe la tabla de destino, elige el motor y revisa los tipos.', 'Type the target table, choose the engine and check the types.'], ['Copia el texto y pruébalo primero en una base de pruebas.', 'Copy the text and try it on a test database first.']],
    [
      [['¿Cuántas filas pongo por INSERT?', 'How many rows per INSERT?'], ['Entre 100 y 500 es un buen punto. SQL Server no admite más de 1000 por instrucción.', 'Between 100 and 500 is a good choice. SQL Server does not allow more than 1000 per statement.']],
      [['¿Para qué envolver en transacción?', 'Why wrap it in a transaction?'], ['Si una fila falla, puedes deshacer todo y la tabla no queda a medias.', 'If a row fails, you can undo everything and the table is not left half loaded.']],
    ],
  ],
  'F1-06': [
    ['Corrige muchos registros a la vez a partir de una hoja: precios nuevos, correos actualizados o cambios de estatus. Cada fila produce un UPDATE con su propio WHERE.', 'Corrects many records at once from a sheet: new prices, updated emails or status changes. Each row produces an UPDATE with its own WHERE.'],
    [['Pega la tabla con encabezados.', 'Paste the table with headers.'], ['Marca qué columna es la clave y cuáles se modifican.', 'Mark which column is the key and which ones change.'], ['Revisa el texto y ejecútalo tú, con respaldo.', 'Check the text and run it yourself, with a backup.']],
    [
      [['¿Por qué rechaza mi clave?', 'Why does it reject my key?'], ['Porque está vacía o se repite. Con una clave repetida, dos filas cambiarían el mismo registro.', 'Because it is empty or repeated. With a repeated key, two rows would change the same record.']],
      [['¿Cómo compruebo antes de aplicar?', 'How do I check before applying it?'], ['Envuelve en transacción, revisa cuántas filas cambió y solo entonces confirma.', 'Wrap it in a transaction, check how many rows changed and only then commit.']],
    ],
  ],
  'F1-09': [
    ['Vuelve legible una consulta que llegó en un solo renglón, para entender sus uniones y filtros o compararla con otra.', 'Makes a query that arrived on a single line readable, to understand its joins and filters or compare it with another.'],
    [['Elige PostgreSQL o SQL Server.', 'Choose PostgreSQL or SQL Server.'], ['Pega la consulta.', 'Paste the query.'], ['Ajusta la sangría y las mayúsculas, y copia el resultado.', 'Set the indentation and capitals, and copy the result.']],
    [
      [['¿Cambia lo que hace la consulta?', 'Does it change what the query does?'], ['No. Solo mueve espacios y mayúsculas de las palabras reservadas; los textos y comentarios quedan igual.', 'No. It only moves spaces and the capitals of keywords; text and comments stay the same.']],
      [['¿Corrige errores de SQL?', 'Does it fix SQL errors?'], ['No, pero al ordenarla es más fácil ver un paréntesis o una coma que falta.', 'No, but once tidy it is easier to spot a missing bracket or comma.']],
    ],
  ],
  'F2-01': [
    ['Antes de publicar un cambio, compara la tabla de pruebas con la de producción y encuentra columnas que faltan, tipos distintos o valores predeterminados diferentes.', 'Before releasing a change, compare the test table with the production one and find missing columns, different types or different default values.'],
    [['Pega el CREATE TABLE original.', 'Paste the original CREATE TABLE.'], ['Pega el nuevo.', 'Paste the new one.'], ['Revisa la lista de diferencias.', 'Check the list of differences.']],
    [
      [['No tengo el CREATE TABLE, ¿qué uso?', 'I do not have the CREATE TABLE. What can I use?'], ['El resultado de consultar information_schema.columns, con column_name y data_type.', 'The result of querying information_schema.columns, with column_name and data_type.']],
      [['¿Se conecta a mi base?', 'Does it connect to my database?'], ['No. Solo compara los textos que pegas y no pide usuario ni contraseña.', 'No. It only compares the text you paste and never asks for a user or password.']],
    ],
  ],
  'F2-02': [
    ['Cruza una lista externa con tus tablas sin crear nada permanente: genera la tabla temporal y sus INSERT a partir de los datos que pegues.', 'Joins an external list with your tables without creating anything permanent: it builds the temporary table and its INSERTs from the data you paste.'],
    [['Pega los datos.', 'Paste the data.'], ['Elige el motor, el nombre y corrige los tipos si hace falta.', 'Choose the engine and the name, and correct the types if needed.'], ['Copia el texto en tu cliente SQL y úsala en un JOIN.', 'Copy the text into your SQL client and use it in a JOIN.']],
    [
      [['¿Cuánto dura la tabla?', 'How long does the table last?'], ['Hasta cerrar la conexión. Si abres otra ventana de consulta, ahí no existirá.', 'Until the connection closes. If you open another query window, it will not exist there.']],
      [['¿Cómo cambio un tipo?', 'How do I change a type?'], ['Escribe la columna y su tipo en "Tipos editados", una por línea. Las demás conservan el detectado.', 'Type the column and its type in "Edited types", one per line. The others keep the detected one.']],
    ],
  ],
  'F2-03A': [
    ['Escribe filtros por día, mes o año que no pierden registros de las últimas horas, un error muy común al usar BETWEEN con fechas.', 'Writes filters by day, month or year that do not lose records from the last hours, a very common mistake when using BETWEEN with dates.'],
    [['Elige el motor y escribe la columna.', 'Choose the engine and type the column.'], ['Selecciona el rango y la fecha.', 'Pick the range and the date.'], ['Copia la condición en tu WHERE.', 'Copy the condition into your WHERE.']],
    [
      [['¿Por qué usa >= y <?', 'Why does it use >= and <?'], ['Así incluye todo el último día, hasta la última fracción de segundo, y permite que la base use su índice.', 'It includes the whole last day, up to the last fraction of a second, and lets the database use its index.']],
      [['¿Toma en cuenta la zona horaria?', 'Does it consider the time zone?'], ['Usa la fecha tal como la escribes. Si tu columna guarda UTC, convierte antes las horas.', 'It uses the date exactly as you type it. If your column stores UTC, convert the times first.']],
    ],
  ],
  'F2-03B': [
    ['Arma condiciones largas con Y y O sin equivocarte en los paréntesis ni en las comillas.', 'Builds long conditions with AND and OR without mistakes in brackets or quotes.'],
    [['Escribe una condición por línea: columna | operador | valor.', 'Type one condition per line: column | operator | value.'], ['Deja una línea vacía para abrir otro grupo.', 'Leave an empty line to start another group.'], ['Elige cómo se unen y copia el WHERE.', 'Choose how they are joined and copy the WHERE.']],
    [
      [['¿Por qué importan los paréntesis?', 'Why do brackets matter?'], ['AND se evalúa antes que OR. Sin paréntesis, "a OR b AND c" no significa lo que parece.', 'AND is evaluated before OR. Without brackets, "a OR b AND c" does not mean what it seems.']],
      [['Mi código empieza con cero, ¿cómo lo escribo?', 'My code starts with zero. How do I write it?'], ['Entre comillas, como "00123". Así se trata como texto y no pierde los ceros.', 'In quotes, such as "00123". That way it is treated as text and keeps its zeros.']],
    ],
  ],
  'F2-04': [
    ['Guarda la respuesta de una API en una tabla: propone columnas y tipos a partir del JSON, y escribe el CREATE TABLE y los INSERT.', 'Stores the response of an API in a table: it suggests columns and types from the JSON, and writes the CREATE TABLE and the INSERTs.'],
    [['Pega el JSON y escribe el nombre de la tabla.', 'Paste the JSON and type the name of the table.'], ['Decide qué hacer con los datos anidados.', 'Decide what to do with nested data.'], ['Revisa los tipos y copia el resultado.', 'Check the types and copy the result.']],
    [
      [['¿Aplanar o guardar como JSON?', 'Flatten or store as JSON?'], ['Aplana si vas a filtrar por esos datos. Guárdalos como JSON si su forma cambia de un registro a otro.', 'Flatten if you will filter by those values. Store them as JSON if their shape changes from one record to another.']],
      [['¿Puedo cambiar el nombre de una columna?', 'Can I rename a column?'], ['Sí, en el campo de mapeo, indicando el campo del JSON y la columna que le corresponde.', 'Yes, in the mapping field, giving the JSON field and the column it goes to.']],
    ],
  ],
};
