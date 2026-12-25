import type { GuideSet } from '.';

export const GUIDES: GuideSet = {
  'F1-12': [
    ['Estima cuánto tardará una carga de trabajo: enviar 10,000 correos, procesar pedidos o revisar expedientes entre varias personas o procesos.', 'Estimates how long a workload will take: sending 10,000 emails, processing orders or reviewing files among several people or processes.'],
    [['Escribe cuántos elementos hay.', 'Type how many items there are.'], ['Indica cuánto tarda cada uno y cuántos se trabajan a la vez.', 'Say how long each takes and how many are done at once.'], ['Lee el tiempo total y las rondas.', 'Read the total time and the rounds.']],
    [
      [['¿Qué son las rondas?', 'What are rounds?'], ['Las veces que todos los trabajadores toman un elemento. Con 10 elementos y 4 trabajadores son 3 rondas.', 'The times that all workers take an item. With 10 items and 4 workers there are 3 rounds.']],
      [['¿Por qué en la realidad tarda más?', 'Why does it take longer in reality?'], ['El cálculo es ideal, sin pausas ni errores. Para incluirlos usa "Concurrencia avanzada".', 'The calculation is ideal, without breaks or errors. To include them, use "Advanced concurrency".']],
    ],
  ],
  'F1-15': [
    ['Averigua qué hora será en otra ciudad, o qué hora local corresponde a un registro en UTC, tomando en cuenta el horario de verano de cada lugar y fecha.', 'Find out what time it will be in another city, or which local time matches a UTC record, considering daylight saving for each place and date.'],
    [['Elige la zona de origen y escribe la fecha y hora.', 'Choose the source zone and type the date and time.'], ['Elige las zonas de destino.', 'Choose the target zones.'], ['Copia el resultado en el formato que necesites.', 'Copy the result in the format you need.']],
    [
      [['¿Por qué se usan nombres como America/Mexico_City?', 'Why are names like America/Mexico_City used?'], ['Porque incluyen la historia de cambios de horario del lugar. Un "GMT-6" fijo se equivoca cuando hay horario de verano.', 'Because they include the history of time changes of the place. A fixed "GMT-6" is wrong when there is daylight saving.']],
      [['¿Qué es una hora ambigua?', 'What is an ambiguous time?'], ['La que ocurre dos veces cuando el reloj se atrasa. La herramienta lo avisa para que elijas cuál es.', 'One that happens twice when clocks go back. The tool warns you so that you can choose which one it is.']],
    ],
  ],
  'F2-23': [
    ['Calcula cuánto tardará en subir un video, copiar un disco o bajar un respaldo, y qué velocidad necesitas para terminar a tiempo.', 'Works out how long it will take to upload a video, copy a disk or download a backup, and which speed you need to finish on time.'],
    [['Elige si buscas el tiempo, la velocidad o el tamaño.', 'Choose whether you want the time, the speed or the size.'], ['Escribe los otros dos datos con su unidad.', 'Type the other two values with their units.'], ['Ajusta la eficiencia si conoces tu conexión real.', 'Adjust the efficiency if you know your real connection.']],
    [
      [['¿Por qué mi internet de 100 baja solo a 12?', 'Why does my 100 connection only download at 12?'], ['Se contrata en megabits (Mb/s) y los archivos se miden en megabytes (MB). Como 1 byte son 8 bits, 100 Mb/s equivalen a 12.5 MB/s.', 'Connections are sold in megabits (Mb/s) and files are measured in megabytes (MB). As 1 byte is 8 bits, 100 Mb/s equals 12.5 MB/s.']],
      [['¿Qué eficiencia pongo?', 'Which efficiency should I use?'], ['Entre 80 y 90 % es razonable por cable; con Wi-Fi, menos.', 'Between 80 and 90% is reasonable on a cable; less on Wi-Fi.']],
    ],
  ],
  'F2-24': [
    ['Planea cuánto disco necesitarás dentro de unos meses, contando el crecimiento de los datos y las copias de respaldo que conservas.', 'Plans how much disk you will need in a few months, counting the growth of the data and the backups you keep.'],
    [['Escribe el volumen actual y cuánto crece al mes.', 'Type the current volume and how much it grows each month.'], ['Indica la compresión y cuántos respaldos guardas.', 'Give the compression and how many backups you keep.'], ['Lee la proyección para el número de meses que elijas.', 'Read the projection for the number of months you choose.']],
    [
      [['¿Compuesto o lineal?', 'Compound or linear?'], ['Lineal si cada mes se agrega más o menos lo mismo. Compuesto si crece en proporción a lo que ya hay.', 'Linear if roughly the same is added every month. Compound if it grows in proportion to what is already there.']],
      [['¿Qué es un respaldo incremental?', 'What is an incremental backup?'], ['El que solo guarda lo que cambió desde el anterior; ocupa mucho menos que uno completo.', 'One that only stores what changed since the previous one; it takes far less space than a full one.']],
    ],
  ],
  'F2-25A': [
    ['Traduce un compromiso como "99.9 % disponible" a minutos de caída reales, o calcula el porcentaje que lograste después de una falla.', 'Translates a commitment such as "99.9% available" into real minutes of downtime, or works out the percentage you reached after an outage.'],
    [['Elige qué quieres calcular.', 'Choose what to calculate.'], ['Escribe el porcentaje o los minutos de caída.', 'Type the percentage or the minutes of downtime.'], ['Indica el periodo y las horas de servicio por día.', 'Give the period and the hours of service per day.']],
    [
      [['¿Cuánto es 99.9 % al mes?', 'How much is 99.9% a month?'], ['En 30 días de servicio continuo, unos 43 minutos de caída.', 'In 30 days of continuous service, about 43 minutes of downtime.']],
      [['¿Cuentan los mantenimientos?', 'Does maintenance count?'], ['Depende de tu contrato. Muchos excluyen las ventanas avisadas con anticipación.', 'It depends on your contract. Many exclude windows announced in advance.']],
    ],
  ],
  'F2-25B': [
    ['Calcula una fecha de entrega o cuántos días de trabajo hay entre dos fechas, sin contar fines de semana ni los días festivos que agregues.', 'Works out a delivery date or how many working days there are between two dates, leaving out weekends and the holidays you add.'],
    [['Elige contar días o sumarlos.', 'Choose whether to count days or add them.'], ['Escribe las fechas y el descanso semanal.', 'Type the dates and the weekly rest days.'], ['Agrega tus días inhábiles, uno por línea.', 'Add your holidays, one per line.']],
    [
      [['¿Ya incluye los días festivos?', 'Are public holidays included?'], ['No, porque cambian según el país, la empresa y el año. Agrégalos como AAAA-MM-DD.', 'No, because they change by country, company and year. Add them as YYYY-MM-DD.']],
      [['¿Se cuenta el primer día?', 'Is the first day counted?'], ['Solo si activas "Contar también el día inicial". Muchos plazos legales empiezan al día siguiente; revisa el tuyo.', 'Only if you turn on "Also count the start day". Many legal deadlines start the next day; check yours.']],
    ],
  ],
  'F2-25C': [
    ['Convierte números como 1767225600, que aparecen en registros y bases de datos, en una fecha que se entiende, y también al revés.', 'Turns numbers such as 1767225600, found in logs and databases, into a readable date, and back again.'],
    [['Elige el sentido de la conversión.', 'Choose the direction of the conversion.'], ['Escribe el valor.', 'Type the value.'], ['Copia la fecha o el número.', 'Copy the date or the number.']],
    [
      [['¿Segundos o milisegundos?', 'Seconds or milliseconds?'], ['Hoy un timestamp en segundos tiene 10 dígitos y en milisegundos 13. Si la fecha sale en 1970, elegiste la unidad equivocada.', 'Today a timestamp in seconds has 10 digits and one in milliseconds has 13. If the date comes out in 1970, you chose the wrong unit.']],
      [['¿En qué zona horaria está?', 'Which time zone is it in?'], ['El timestamp siempre cuenta desde el 1 de enero de 1970 en UTC. La hora local depende del lugar.', 'A timestamp always counts from 1 January 1970 in UTC. The local time depends on the place.']],
    ],
  ],
  'F2-25D': [
    ['Mide el tiempo exacto entre dos momentos: la duración de un turno, un viaje o una falla, incluso si cruza la medianoche o varios días.', 'Measures the exact time between two moments: the length of a shift, a trip or an outage, even across midnight or several days.'],
    [['Escribe la fecha y hora de inicio.', 'Type the start date and time.'], ['Escribe las del final.', 'Type the end ones.'], ['Lee la diferencia en distintas unidades.', 'Read the difference in several units.']],
    [
      [['¿Cómo paso los minutos a horas para nómina?', 'How do I turn minutes into hours for payroll?'], ['Divide los minutos entre 60: 7 horas 30 minutos son 7.5 horas, no 7.30.', 'Divide the minutes by 60: 7 hours 30 minutes is 7.5 hours, not 7.30.']],
      [['¿Descuenta fines de semana?', 'Does it leave out weekends?'], ['No, mide el tiempo corrido. Para contar solo días de trabajo usa "Fechas y días hábiles".', 'No, it measures elapsed time. To count only working days, use the business days tool.']],
    ],
  ],
  'F2-26': [
    ['Compara cuántas personas o procesos necesitas para terminar a tiempo, considerando horario, pausas, rendimiento y trabajo que hay que repetir.', 'Compares how many people or processes you need to finish on time, considering hours, breaks, yield and work that has to be repeated.'],
    [['Escribe los elementos y cuánto tarda cada uno.', 'Type the items and how long each takes.'], ['Indica los equipos que quieres comparar, el horario y las pausas.', 'Give the team sizes to compare, the hours and the breaks.'], ['Compara la fecha de término de cada escenario.', 'Compare the end date of each scenario.']],
    [
      [['¿Qué es el rendimiento?', 'What is the yield?'], ['El porcentaje del tiempo que de verdad se aprovecha. Con 80 %, de cada hora se trabajan 48 minutos.', 'The share of time that is really used. At 80%, 48 minutes of every hour are worked.']],
      [['¿El doble de personas tarda la mitad?', 'Do twice as many people take half the time?'], ['En el cálculo sí, si el trabajo se reparte bien. En la práctica, coordinar a más gente también toma tiempo.', 'In the calculation, yes, if the work can be shared. In practice, coordinating more people also takes time.']],
    ],
  ],
  'F2-39A': [
    ['Agrega el IVA a un precio o averigua cuánto llevaba uno que ya lo incluía. También calcula lo que te retiene una empresa por honorarios, renta o RESICO.', 'Adds Mexican VAT to a price or finds out how much was included in one. It also works out what a company withholds for fees, rent or RESICO.'],
    [['Escribe la cantidad.', 'Type the amount.'], ['Indica si es antes de impuestos o el total.', 'Say whether it is before taxes or the total.'], ['Elige la tasa y la retención, y lee el desglose.', 'Choose the rate and the withholding, and read the breakdown.']],
    [
      [['¿Por qué no se quita el IVA restando 16 %?', 'Why not remove VAT by subtracting 16%?'], ['Porque el 16 % se calculó sobre el precio sin IVA. Hay que dividir entre 1.16: 1,160 entre 1.16 son 1,000.', 'Because the 16% was calculated on the price without VAT. You have to divide by 1.16: 1,160 divided by 1.16 is 1,000.']],
      [['¿Qué retenciones usa?', 'Which withholdings does it use?'], ['ISR de 10 % en honorarios y renta, y de 1.25 % en RESICO; en ambos casos, dos terceras partes del IVA. Confírmalo con tu contador.', 'Income tax of 10% for fees and rent, and 1.25% for RESICO; in both cases, two thirds of the VAT. Confirm it with your accountant.']],
    ],
  ],
  'F2-39B': [
    ['Averigua cuánto pagas con un descuento, cuánto subió la renta o qué porcentaje de una meta llevas, sin acordarte de la fórmula.', 'Find out what you pay with a discount, how much the rent went up or what share of a goal you have reached, without remembering the formula.'],
    [['Elige qué quieres saber.', 'Choose what you want to know.'], ['Escribe las cantidades.', 'Type the amounts.'], ['Lee el resultado y la diferencia.', 'Read the result and the difference.']],
    [
      [['¿30 % más 10 % es 40 %?', 'Is 30% plus 10% the same as 40%?'], ['No, es 37 %. El segundo descuento se aplica al precio ya rebajado: 100 baja a 70 y después a 63.', 'No, it is 37%. The second discount applies to the reduced price: 100 drops to 70 and then to 63.']],
      [['Bajó 20 % y subió 20 %, ¿quedó igual?', 'It fell 20% and rose 20%. Is it the same?'], ['No. 100 baja a 80, y el 20 % de 80 son 16: queda en 96.', 'No. 100 drops to 80, and 20% of 80 is 16: it ends at 96.']],
    ],
  ],
  'F2-39C': [
    ['Escribe la cantidad con letra como se usa en cheques, recibos, pagarés y contratos en México, con centavos y "M.N.".', 'Writes amounts in words as used on cheques, receipts, promissory notes and contracts in Mexico, including cents.'],
    [['Elige moneda, idioma y estilo de letras.', 'Choose currency, language and letter style.'], ['Escribe una cantidad por línea.', 'Type one amount per line.'], ['Copia el texto.', 'Copy the text.']],
    [
      [['¿"Mil" o "un mil"?', 'Why is there an option for "un mil"?'], ['En español lo correcto es "mil". Algunos bancos y empresas piden "un mil" para que nadie agregue una palabra antes; puedes activarlo.', 'Correct Spanish is "mil". Some banks and companies ask for "un mil" so that nobody can add a word before it; you can turn it on.']],
      [['¿Qué significa M.N.?', 'What does M.N. mean?'], ['Moneda nacional. Se escribe después de los centavos cuando la cantidad es en pesos.', '"Moneda nacional", or national currency. It goes after the cents when the amount is in pesos.']],
    ],
  ],
  'F3-16A': [
    ['Ayuda a decidir entre varias opciones, como proveedores, departamentos o proyectos, dando un peso a lo que más te importa y calificando cada una.', 'Helps you decide among several options, such as suppliers, apartments or projects, by weighing what matters most and scoring each one.'],
    [['Escribe los criterios con su peso y si conviene un número mayor o menor.', 'Type the criteria with their weight and whether a higher or lower number is better.'], ['Pega la tabla de opciones con sus calificaciones.', 'Paste the table of options with their scores.'], ['Revisa el orden y expórtalo.', 'Check the ranking and export it.']],
    [
      [['¿Cómo elijo los pesos?', 'How do I choose the weights?'], ['Reparte 100 puntos entre los criterios antes de calificar. Si los decides después, es fácil favorecer a tu preferida.', 'Share 100 points among the criteria before scoring. If you decide them afterwards, it is easy to favour your preferred option.']],
      [['¿Qué hago con el costo?', 'What about the cost?'], ['Marca ese criterio como "menor", porque un número bajo es mejor.', 'Mark that criterion as "lower", because a low number is better.']],
    ],
  ],
};
