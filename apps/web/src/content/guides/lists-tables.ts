import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F1-02': [
    ['Responde preguntas como "¿quién se inscribió pero no pagó?" o "¿qué productos ya no están en el catálogo nuevo?" sin buscar uno por uno ni escribir fórmulas.', 'Answers questions such as "who signed up but did not pay?" or "which products are missing from the new catalog?" without searching one by one or writing formulas.'],
    [['Pega una lista en A y la otra en B.', 'Paste one list in A and the other in B.'], ['Indica qué separa los elementos y si importan las mayúsculas.', 'Say what separates the items and whether capitals matter.'], ['Mira los que coinciden, los que solo están en A y los que solo están en B.', 'See the ones that match, those only in A and those only in B.']],
    [
      [['Hay dos nombres iguales y los marca como distintos, ¿por qué?', 'Two equal names are shown as different. Why?'], ['Suele haber un espacio de más o un acento diferente. Activa el recorte de espacios y revisa los acentos.', 'There is usually an extra space or a different accent. Turn on trimming and check the accents.']],
      [['¿Puedo pegar columnas de Excel?', 'Can I paste columns from Excel?'], ['Sí. Copia una columna y pégala: cada celda queda en su propio renglón.', 'Yes. Copy a column and paste it: each cell lands on its own line.']],
    ],
  ],
  'F1-03': [
    ['Deja una sola copia de cada correo, código o fila de una tabla, y te dice exactamente qué quitó para que puedas comprobarlo.', 'Leaves a single copy of each email, code or table row, and tells you exactly what it removed so that you can check.'],
    [['Pega las líneas o la tabla.', 'Paste the lines or the table.'], ['Elige si comparas la línea completa o solo ciertas columnas.', 'Choose whether to compare the whole line or only certain columns.'], ['Decide si se conserva la primera o la última, y copia el resultado.', 'Decide whether to keep the first or the last one, and copy the result.']],
    [
      [['¿Cuándo comparo por columna?', 'When should I compare by column?'], ['Cuando la fila cambia pero el dato clave es el mismo: por ejemplo, un cliente con el mismo correo y dos teléfonos.', 'When the row changes but the key value is the same: for example, a customer with the same email and two phone numbers.']],
      [['¿Conservo la primera o la última?', 'Should I keep the first or the last?'], ['La última, si tu lista está en orden de fecha y quieres el dato más reciente. En los demás casos, la primera.', 'The last, if your list is in date order and you want the latest value. Otherwise, the first.']],
    ],
  ],
  'F1-17': [
    ['Compara dos versiones de una tabla, como el inventario de este mes y el del pasado, y señala qué filas son nuevas, cuáles desaparecieron y qué celdas cambiaron.', 'Compares two versions of a table, such as this month\'s stock and last month\'s, and shows which rows are new, which are gone and which cells changed.'],
    [['Carga o pega la tabla anterior en A y la nueva en B.', 'Load or paste the old table in A and the new one in B.'], ['Elige la columna que identifica cada fila, como el código.', 'Choose the column that identifies each row, such as the code.'], ['Revisa los cambios y exporta el reporte.', 'Check the changes and export the report.']],
    [
      [['¿Qué es la columna clave?', 'What is the key column?'], ['La que no se repite y sirve para reconocer la misma fila en ambas tablas: folio, código o correo. Puedes combinar varias.', 'The one that never repeats and lets you recognize the same row in both tables: number, code or email. You can combine several.']],
      [['Marca 10 y 10.0 como diferentes, ¿cómo lo evito?', 'It shows 10 and 10.0 as different. How do I avoid that?'], ['Activa la equivalencia numérica para comparar por valor y no por la forma en que está escrito.', 'Turn on numeric equivalence to compare by value and not by how it is written.']],
    ],
  ],
  'F1-20': [
    ['Arregla archivos CSV que se abren con todo en una sola columna, con letras raras en lugar de acentos o con filas desalineadas.', 'Fixes CSV files that open with everything in one column, with odd letters instead of accents or with misaligned rows.'],
    [['Carga el archivo o pega su contenido.', 'Load the file or paste its content.'], ['Revisa el separador detectado y las filas con problemas.', 'Check the detected separator and the problem rows.'], ['Elige cómo tratar las columnas de más y descarga el CSV limpio.', 'Choose how to treat extra columns and download the clean CSV.']],
    [
      [['¿Por qué Excel muestra mal los acentos?', 'Why does Excel show accents wrongly?'], ['No reconoce la codificación del archivo. Deja activada la opción "Incluir BOM UTF-8" y los mostrará bien.', 'It does not recognize the encoding of the file. Leave "Include UTF-8 BOM" on and it will show them properly.']],
      [['¿Qué es el modo seguro contra fórmulas?', 'What is the safe mode against formulas?'], ['Evita que un dato que empieza con = o + se ejecute como fórmula al abrir el archivo en una hoja de cálculo.', 'It keeps a value that starts with = or + from running as a formula when the file is opened in a spreadsheet.']],
    ],
  ],
  'F2-07B': [
    ['Crea folios, números de boleto, códigos de inventario o nombres de archivo en serie, listos para pegar en una columna.', 'Creates reference numbers, ticket numbers, stock codes or file names in series, ready to paste into a column.'],
    [['Escribe el inicio, el fin y el paso.', 'Type the start, the end and the step.'], ['Indica cuántos dígitos quieres y el texto de antes y después.', 'Say how many digits you want and the text before and after.'], ['Copia la lista.', 'Copy the list.']],
    [
      [['¿Cómo obtengo FAC-0001?', 'How do I get INV-0001?'], ['Pon "FAC-" en el prefijo y 4 en los dígitos mínimos.', 'Put "INV-" in the prefix and 4 in the minimum digits.']],
      [['¿Puedo contar hacia atrás?', 'Can I count backwards?'], ['Sí: usa un inicio mayor que el fin y un paso negativo, como -1.', 'Yes: use a start greater than the end and a negative step, such as -1.']],
    ],
  ],
  'F2-09A': [
    ['Abre en Excel los datos que entrega una API o un sistema en formato JSON, para filtrarlos, sumarlos o compartirlos con quien no programa.', 'Opens in Excel the data that an API or system delivers as JSON, to filter it, add it up or share it with people who do not code.'],
    [['Pega el JSON.', 'Paste the JSON.'], ['Ponle nombre al archivo y decide si se detectan números.', 'Name the file and decide whether to detect numbers.'], ['Descarga el libro .xlsx.', 'Download the .xlsx workbook.']],
    [
      [['¿Qué significa aplanar objetos?', 'What does flattening objects mean?'], ['Un dato dentro de otro se convierte en columna: "cliente" con "nombre" pasa a ser cliente.nombre.', 'A value inside another becomes a column: "customer" with "name" turns into customer.name.']],
      [['¿Por qué un número largo quedó como texto?', 'Why did a long number stay as text?'], ['Excel solo conserva 15 dígitos. Como texto se mantiene completo, igual que los códigos que empiezan con cero.', 'Excel only keeps 15 digits. As text it stays complete, like codes that start with zero.']],
    ],
  ],
  'F2-09B': [
    ['Evita el problema clásico de abrir un CSV con doble clic y perder los ceros de un código postal o ver un número largo como 1.23E+15.', 'Avoids the classic problem of double-clicking a CSV and losing the zeros of a postcode or seeing a long number as 1.23E+15.'],
    [['Pega o carga el CSV o TSV.', 'Paste or load the CSV or TSV.'], ['Indica si la primera fila tiene los encabezados.', 'Say whether the first row holds the headers.'], ['Descarga el archivo de Excel.', 'Download the Excel file.']],
    [
      [['¿Qué separadores reconoce?', 'Which separators does it recognize?'], ['Coma, punto y coma, y tabulador, que es el que se usa al copiar celdas de Excel.', 'Comma, semicolon and tab, which is the one used when you copy cells from Excel.']],
      [['¿Y si quiero que todo sea texto?', 'What if I want everything as text?'], ['Elige "Todo como texto". Conviene para teléfonos, folios y números de cuenta.', 'Choose "Everything as text". It suits phone numbers, codes and account numbers.']],
    ],
  ],
  'F2-11': [
    ['Llena una pantalla, tabla o demostración con personas, fechas y cantidades inventadas, para no usar datos reales de clientes en las pruebas.', 'Fills a screen, table or demo with made-up people, dates and amounts, so that no real customer data is used in tests.'],
    [['Escribe un campo por línea con su tipo.', 'Type one field per line with its type.'], ['Elige cuántos registros y el formato.', 'Choose how many records and the format.'], ['Copia o descarga los datos.', 'Copy or download the data.']],
    [
      [['¿Para qué sirve la semilla?', 'What is the seed for?'], ['Con la misma semilla y el mismo esquema salen siempre los mismos datos, y así una prueba se puede repetir.', 'The same seed and fields always give the same data, so a test can be repeated.']],
      [['¿Las personas existen?', 'Are the people real?'], ['No. Los nombres se combinan al azar. Si alguno coincide con alguien real, es casualidad.', 'No. Names are combined at random. If one matches a real person, it is a coincidence.']],
    ],
  ],
  'F2-38': [
    ['Pasa las facturas que descargas del SAT a una tabla con fecha, folio, emisor, receptor, impuestos y total, en lugar de abrirlas y capturarlas una por una.', 'Puts the invoices you download from the SAT (Mexican tax authority) into a table with date, number, issuer, recipient, taxes and total, instead of opening and typing them one by one.'],
    [['Elige los XML sueltos o el ZIP del SAT.', 'Choose the loose XML files or the ZIP from the SAT.'], ['Presiona Ejecutar y revisa los totales.', 'Press Run and check the totals.'], ['Descarga el Excel con sus hojas de facturas, conceptos y pagos.', 'Download the Excel file with its sheets of invoices, items and payments.']],
    [
      [['¿Detecta facturas canceladas?', 'Does it detect cancelled invoices?'], ['No. Ese dato no viene dentro del XML; hay que consultarlo en el portal del SAT.', 'No. That information is not inside the XML; it has to be checked on the SAT website.']],
      [['¿Qué pasa con las repetidas?', 'What happens with repeated ones?'], ['Se cuentan una sola vez, según su folio fiscal (UUID), aunque el archivo tenga otro nombre.', 'They are counted once, by their fiscal number (UUID), even if the file has another name.']],
    ],
  ],
  'F3-15': [
    ['Encuentra qué cambió entre dos versiones de un contrato o de una hoja de cálculo cuando nadie usó el control de cambios.', 'Finds what changed between two versions of a contract or spreadsheet when nobody used change tracking.'],
    [['Elige la versión anterior y la nueva.', 'Choose the old version and the new one.'], ['Indica si ignoras espacios o mayúsculas.', 'Say whether to ignore spaces or capitals.'], ['Ejecuta y lee las diferencias.', 'Run it and read the differences.']],
    [
      [['¿Detecta cambios de formato?', 'Does it detect formatting changes?'], ['No, compara el texto. Un cambio de color, letra o imagen no aparece.', 'No, it compares the text. A change of colour, font or picture is not shown.']],
      [['¿Puedo comparar dos PDF?', 'Can I compare two PDFs?'], ['Aquí no. Sácales primero el texto con "PDF a texto" y compáralos en "Comparador de textos".', 'Not here. Take out their text with "PDF to text" first and compare it in the text comparison tool.']],
    ],
  ],
};
