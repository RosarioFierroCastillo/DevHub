import type { L } from '@/core/schema/schemaTool';

export type PageId = 'about' | 'faq' | 'contact' | 'privacy' | 'terms';

export interface PageSection {
  title: L;
  text?: readonly L[];
  items?: readonly L[];
  links?: ReadonlyArray<readonly [label: L, url: string]>;
  /** Only when this part of the site is on */
  when?: 'ads' | 'network';
}

export interface ContentPage {
  path: string;
  title: L;
  lead: L;
  /** ISO date of the last change, for legal texts */
  updated?: string;
  sections: readonly PageSection[];
}

export const PAGES: Record<PageId, ContentPage> = {
  about: {
    path: '/nosotros',
    title: ['Nosotros', 'About us'],
    lead: [
      '{name} reúne en un solo lugar las herramientas que hacen falta a diario: unir un PDF, bajar el peso de una foto, sacar el audio de un video, calcular el IVA o limpiar una lista de Excel.',
      '{name} brings together the tools people need every day: merging a PDF, shrinking a photo, pulling the audio out of a video, working out VAT or cleaning a list from Excel.',
    ],
    sections: [
      {
        title: ['Por qué existe', 'Why it exists'],
        text: [
          [
            'Muchas tareas pequeñas terminan en una página que pide registrarse, sube tu archivo a un servidor desconocido o te limita a dos usos por día. Para unir dos recibos no debería hacer falta entregar una copia de ellos a nadie.',
            'Many small tasks end on a page that asks you to register, uploads your file to an unknown server or limits you to two uses a day. Merging two receipts should not mean handing a copy of them to anyone.',
          ],
          [
            'Por eso aquí el trabajo lo hace tu propio navegador. Abres la herramienta, eliges el archivo, ves el resultado y lo descargas. El archivo no viaja por internet.',
            'That is why your own browser does the work here. You open the tool, choose the file, see the result and download it. The file does not travel over the internet.',
          ],
        ],
      },
      {
        title: ['Misión', 'Mission'],
        text: [[
          'Resolver tareas cotidianas con archivos, textos y cálculos de forma clara y privada, para cualquier persona y sin instalar programas.',
          'To solve everyday tasks with files, text and calculations in a clear and private way, for anyone and without installing programs.',
        ]],
      },
      {
        title: ['Visión', 'Vision'],
        text: [[
          'Ser el primer lugar al que acudas cuando un archivo no abre, pesa demasiado o está en el formato equivocado, y que nunca tengas que elegir entre comodidad y privacidad.',
          'To be the first place you turn to when a file will not open, weighs too much or is in the wrong format, without ever having to choose between convenience and privacy.',
        ]],
      },
      {
        title: ['Lo que cuidamos', 'What we care about'],
        items: [
          ['Tus archivos se quedan contigo: las herramientas marcadas como "Procesamiento local" no los envían a ningún servidor.', 'Your files stay with you: tools marked "Local processing" do not send them to any server.'],
          ['Avisos honestos: si una conversión pierde algo o una función tiene un límite, la pantalla lo dice.', 'Honest notices: if a conversion loses something or a feature has a limit, the screen says so.'],
          ['Ver antes de descargar: los PDF y las imágenes se muestran para que revises el resultado.', 'See before you download: PDFs and pictures are shown so that you can check the result.'],
          ['Para todos: funciona en computadora y celular, con teclado, en español e inglés.', 'For everyone: it works on computers and phones, with a keyboard, in Spanish and English.'],
        ],
      },
      {
        title: ['Para quién es', 'Who it is for'],
        text: [[
          'Para quien prepara documentos en una oficina, estudiantes, contadores que reciben facturas en XML, pequeños negocios y también programadores: hay herramientas de SQL, JSON y comandos de consola junto a las de uso general.',
          'For people who prepare documents in an office, students, accountants who receive XML invoices, small businesses and also developers: there are tools for SQL, JSON and console commands next to the general ones.',
        ]],
      },
    ],
  },
  faq: {
    path: '/preguntas-frecuentes',
    title: ['Preguntas frecuentes', 'Frequently asked questions'],
    lead: ['Lo que más conviene saber antes de usar {name}. Cada herramienta tiene además su propia guía al final de su página.', 'What is most useful to know before using {name}. Each tool also has its own guide at the end of its page.'],
    sections: [
      {
        title: ['¿Mis archivos se suben a internet?', 'Are my files uploaded to the internet?'],
        text: [[
          'No, en las herramientas marcadas como "Procesamiento local", que son casi todas. El navegador lee el archivo desde tu equipo y crea el resultado ahí mismo. Una forma de comprobarlo es abrir la herramienta, desconectar el internet y usarla: sigue funcionando.',
          'No, in the tools marked "Local processing", which are almost all of them. The browser reads the file from your device and creates the result right there. One way to check is to open the tool, disconnect from the internet and use it: it keeps working.',
        ]],
      },
      {
        title: ['¿Necesito crear una cuenta?', 'Do I need an account?'],
        text: [['No. No hay registro ni contraseña. Las herramientas favoritas y recientes se recuerdan solo en el navegador que estás usando.', 'No. There is no registration or password. Favorite and recent tools are remembered only in the browser you are using.']],
      },
      {
        title: ['¿Funciona en el celular?', 'Does it work on a phone?'],
        text: [[
          'Sí. Las pantallas se acomodan al tamaño del teléfono y puedes firmar un PDF con el dedo. Con archivos muy grandes conviene una computadora, porque el trabajo lo hace la memoria de tu equipo.',
          'Yes. The screens adapt to the size of the phone and you can sign a PDF with your finger. A computer is better for very large files, because the work is done with the memory of your device.',
        ]],
      },
      {
        title: ['¿Puedo usarlo sin internet?', 'Can I use it without internet?'],
        text: [[
          'Sí, después de la primera visita. La herramienta "App y uso sin conexión" explica cómo instalar la página como aplicación y muestra si la copia ya está lista. Las consultas de red sí necesitan conexión.',
          'Yes, after the first visit. The "App and offline use" tool explains how to install the page as an app and shows whether the copy is ready. Network lookups do need a connection.',
        ]],
        links: [[['Abrir App y uso sin conexión', 'Open App and offline use'], '/herramientas/app-sin-conexion']],
      },
      {
        title: ['¿Cuál es el tamaño máximo de los archivos?', 'What is the maximum file size?'],
        text: [[
          'Depende de la herramienta. La mayoría de las conversiones acepta archivos de hasta 25 MB; editar, firmar u organizar un PDF, hasta 100 MB; y extraer audio de un video, hasta 4 GB. Si un archivo pasa del límite, la página lo avisa antes de empezar.',
          'It depends on the tool. Most conversions take files of up to 25 MB; editing, signing or organizing a PDF, up to 100 MB; and extracting audio from a video, up to 4 GB. If a file is over the limit, the page tells you before it starts.',
        ]],
      },
      {
        title: ['¿Cambia mi archivo original?', 'Does my original file change?'],
        text: [['No. Siempre se crea un archivo nuevo que tú descargas. El original queda igual en tu equipo.', 'No. A new file is always created for you to download. The original stays the same on your device.']],
      },
      {
        title: ['Cerré la página antes de descargar, ¿puedo recuperar el resultado?', 'I closed the page before downloading. Can I get the result back?'],
        text: [['No. Como nada se guarda, el resultado desaparece al cerrar o recargar la página. Vuelve a elegir el archivo y repite la operación.', 'No. As nothing is stored, the result disappears when you close or reload the page. Choose the file again and repeat the operation.']],
      },
      {
        title: ['¿El resultado de una conversión es idéntico al original?', 'Is a converted file identical to the original?'],
        text: [[
          'No siempre. Un PDF no guarda párrafos ni tablas como Word o Excel, así que la herramienta los reconstruye. Los documentos sencillos quedan muy parecidos; los que tienen muchas columnas o un diseño complicado pueden necesitar retoques.',
          'Not always. A PDF does not store paragraphs or tables the way Word or Excel do, so the tool rebuilds them. Simple documents come out very similar; those with many columns or a complex design may need touching up.',
        ]],
      },
      {
        title: ['¿Por qué hay anuncios?', 'Why are there ads?'],
        when: 'ads',
        text: [[
          'Ayudan a mantener la página disponible sin cobrar por usarla. Los colocamos lejos de los botones y nunca aparecen en las herramientas de contraseñas, firmas, facturas o datos personales.',
          'They help keep the page available without charging for its use. We place them away from the buttons, and they never appear in the tools for passwords, signatures, invoices or personal data.',
        ]],
      },
      {
        title: ['Algo no funciona, ¿qué hago?', 'Something does not work. What do I do?'],
        text: [[
          'Lee el aviso que aparece arriba del resultado: suele decir qué dato falta o qué tiene el archivo. Prueba también con el botón "Cargar ejemplo ficticio" para saber si el problema es del archivo. Si continúa, escríbenos.',
          'Read the notice above the result: it usually says what is missing or what is wrong with the file. Also try the "Load synthetic sample" button to find out whether the problem is in the file. If it continues, write to us.',
        ]],
        links: [[['Ir a Contacto', 'Go to Contact'], '/contacto']],
      },
    ],
  },
  contact: {
    path: '/contacto',
    title: ['Contacto', 'Contact'],
    lead: ['¿Encontraste un error, te falta una herramienta o tienes una duda sobre privacidad? Queremos leerte.', 'Found a mistake, missing a tool or have a question about privacy? We want to hear from you.'],
    sections: [
      {
        title: ['Para resolver un error más rápido', 'To solve an error faster'],
        text: [['Cuéntanos:', 'Tell us:']],
        items: [
          ['El nombre de la herramienta.', 'The name of the tool.'],
          ['Qué hiciste y qué esperabas que pasara.', 'What you did and what you expected to happen.'],
          ['El mensaje que apareció, tal como se lee.', 'The message that appeared, exactly as it reads.'],
          ['Si usas computadora o celular, y con qué navegador.', 'Whether you use a computer or a phone, and which browser.'],
        ],
      },
      {
        title: ['No envíes archivos privados', 'Do not send private files'],
        text: [[
          'Nosotros no podemos ver lo que abres en las herramientas, y tampoco lo necesitamos para ayudarte. Si hace falta un ejemplo, usa uno con datos inventados. Nunca mandes contraseñas, facturas ni identificaciones.',
          'We cannot see what you open in the tools, and we do not need it to help you. If an example is needed, use one with made-up data. Never send passwords, invoices or identity documents.',
        ]],
      },
      {
        title: ['Sugerencias', 'Suggestions'],
        text: [[
          'Si propones una herramienta nueva, explica la tarea completa: qué archivo recibes, qué necesitas obtener y cada cuándo lo haces. Eso nos ayuda más que el nombre de otro programa.',
          'If you suggest a new tool, explain the whole task: which file you receive, what you need to get and how often you do it. That helps us more than the name of another program.',
        ]],
      },
    ],
  },
  privacy: {
    path: '/privacidad',
    title: ['Aviso de privacidad', 'Privacy notice'],
    lead: ['Qué pasa con tus archivos y datos cuando usas {name}, explicado sin rodeos.', 'What happens to your files and data when you use {name}, explained plainly.'],
    updated: '2026-12-25',
    sections: [
      {
        title: ['En resumen', 'In short'],
        items: [
          ['No pedimos nombre, correo ni registro.', 'We do not ask for a name, an email address or registration.'],
          ['Lo que abres en una herramienta de "Procesamiento local" no se envía, no se registra y no se guarda.', 'What you open in a "Local processing" tool is not sent, logged or stored.'],
          ['No vendemos ni compartimos listas de usuarios, porque no las tenemos.', 'We do not sell or share lists of users, because we do not have any.'],
        ],
      },
      {
        title: ['Tus archivos y textos', 'Your files and text'],
        text: [[
          'Las herramientas de "Procesamiento local" trabajan por completo dentro de tu navegador. Los documentos, fotos, audios, contraseñas y textos se leen en la memoria de tu equipo y desaparecen al cerrar la página. Solo queda lo que tú descargas.',
          '"Local processing" tools work entirely inside your browser. Documents, photos, audio, passwords and text are read into the memory of your device and disappear when you close the page. Only what you download remains.',
        ]],
      },
      {
        title: ['Herramientas que usan el servidor', 'Tools that use the server'],
        when: 'network',
        text: [[
          'Las utilerías marcadas como "Requiere servidor" envían el dominio o la dirección que escribas al servidor de este sitio, que consulta a un servicio de nombres (DNS) y se conecta al sitio indicado. No se guarda historial. Tu dirección IP se usa durante un minuto, solo en memoria, para limitar el número de consultas.',
          'Tools marked "Server processing" send the domain or address you type to the server of this site, which queries a name service (DNS) and connects to that site. No history is stored. Your IP address is used for one minute, in memory only, to limit the number of queries.',
        ]],
      },
      {
        title: ['Lo que se guarda en tu navegador', 'What is stored in your browser'],
        items: [
          ['Tus preferencias: idioma, tema claro u oscuro, y qué herramientas marcaste como favoritas o usaste hace poco.', 'Your preferences: language, light or dark theme, and which tools you marked as favorites or used recently.'],
          ['Una copia de los archivos de la página, para que funcione sin internet.', 'A copy of the files of the page, so that it works without internet.'],
        ],
        text: [['Solo lo siguiente, y puedes borrarlo cuando quieras desde la configuración de tu navegador, en los datos de este sitio:', 'Only the following, and you can delete it whenever you like in the settings of your browser, in the data of this site:']],
      },
      {
        title: ['Registros técnicos del servidor', 'Technical server logs'],
        text: [[
          'Como cualquier página web, el servidor puede registrar la dirección IP, la fecha y la página solicitada, para mantener el servicio y protegerlo de abusos. Esos registros no contienen tus archivos ni lo que escribes.',
          'Like any web page, the server may log the IP address, the date and the page requested, to keep the service running and protect it from abuse. Those logs do not contain your files or what you type.',
        ]],
      },
      {
        title: ['Anuncios y cookies', 'Ads and cookies'],
        when: 'ads',
        text: [
          [
            'Esta página muestra anuncios de Google AdSense. Google y otros proveedores usan cookies y datos como la dirección IP para mostrar anuncios, limitar cuántas veces ves el mismo, medir resultados y evitar fraudes. Esas cookies pueden basarse en visitas anteriores a este u otros sitios.',
            'This page shows ads from Google AdSense. Google and other vendors use cookies and data such as the IP address to show ads, limit how often you see the same one, measure results and prevent fraud. Those cookies may be based on earlier visits to this or other sites.',
          ],
          [
            'Pedimos a Google anuncios no personalizados, que se eligen por el tema de la página y no por tu historial. En los países donde la ley lo exige, antes de usar cookies se muestra un mensaje para que aceptes o rechaces.',
            'We ask Google for non-personalized ads, which are chosen by the topic of the page and not by your history. In countries where the law requires it, a message lets you accept or refuse before cookies are used.',
          ],
          [
            'Los anuncios no reciben tus archivos. En las herramientas de contraseñas, claves, firmas, facturas y datos personales no se carga publicidad.',
            'Ads do not receive your files. No advertising is loaded in the tools for passwords, keys, signatures, invoices and personal data.',
          ],
        ],
        links: [
          [['Configurar los anuncios de Google', 'Google ad settings'], 'https://adssettings.google.com/'],
          [['Cómo usa Google los datos de los sitios', 'How Google uses data from sites'], 'https://policies.google.com/technologies/partner-sites'],
          [['Rechazar anuncios de otros proveedores', 'Opt out of other vendors'], 'https://www.aboutads.info/choices/'],
        ],
      },
      {
        title: ['Tus derechos', 'Your rights'],
        text: [[
          'Puedes pedir acceso, corrección o eliminación de datos personales, u oponerte a su uso, desde la página de Contacto. Como no creamos cuentas ni guardamos lo que procesas, lo habitual es que solo existan registros técnicos temporales.',
          'You can ask for access, correction or deletion of personal data, or object to its use, from the Contact page. As we do not create accounts or store what you process, usually only temporary technical logs exist.',
        ]],
        links: [[['Ir a Contacto', 'Go to Contact'], '/contacto']],
      },
      {
        title: ['Menores de edad', 'Children'],
        text: [['La página no está dirigida a menores de 13 años ni les pide datos.', 'The page is not aimed at children under 13 and does not ask them for data.']],
      },
      {
        title: ['Cambios a este aviso', 'Changes to this notice'],
        text: [['Si algo cambia, actualizaremos este texto y la fecha que aparece arriba.', 'If anything changes, we will update this text and the date shown above.']],
      },
    ],
  },
  terms: {
    path: '/terminos',
    title: ['Términos de uso', 'Terms of use'],
    lead: ['Al usar {name} aceptas estas condiciones. Son pocas y están en lenguaje sencillo.', 'By using {name} you accept these terms. They are few and in plain language.'],
    updated: '2026-12-25',
    sections: [
      {
        title: ['Uso permitido', 'Permitted use'],
        text: [[
          'Puedes usar las herramientas para asuntos personales, escolares o de trabajo. Usa solo archivos tuyos o que tengas permiso de modificar, y no intentes dañar el sitio ni usarlo para actividades ilegales.',
          'You can use the tools for personal, school or work matters. Only use files that are yours or that you are allowed to modify, and do not try to damage the site or use it for illegal activities.',
        ]],
      },
      {
        title: ['Tus archivos siguen siendo tuyos', 'Your files are still yours'],
        text: [['No adquirimos ningún derecho sobre lo que procesas ni sobre los resultados.', 'We do not acquire any right over what you process or over the results.']],
      },
      {
        title: ['Revisa antes de usar el resultado', 'Check before you use the result'],
        text: [
          [
            'Conserva siempre tu archivo original y revisa el resultado, sobre todo si es para un trámite. La firma que se coloca en un PDF es una imagen, no una firma electrónica con certificado.',
            'Always keep your original file and check the result, especially if it is for official paperwork. The signature placed on a PDF is a picture, not an electronic signature with a certificate.',
          ],
          [
            'Las calculadoras de impuestos y las tablas de facturas son una ayuda y no sustituyen a un contador. Los comandos y textos SQL se generan para que una persona los revise: la página nunca los ejecuta. Prueba primero con un respaldo.',
            'The tax calculators and invoice tables are an aid and do not replace an accountant. Commands and SQL text are generated for a person to review: the page never runs them. Try them on a backup first.',
          ],
        ],
      },
      {
        title: ['Disponibilidad y responsabilidad', 'Availability and liability'],
        text: [[
          'Trabajamos para que todo funcione bien, pero el servicio se ofrece como está y puede cambiar o interrumpirse. En la medida que la ley lo permita, no respondemos por pérdidas derivadas de usar un resultado sin revisarlo.',
          'We work to keep everything running well, but the service is offered as is and may change or stop. As far as the law allows, we are not liable for losses that come from using a result without checking it.',
        ]],
      },
      {
        title: ['Anuncios y enlaces', 'Ads and links'],
        when: 'ads',
        text: [['Los anuncios y enlaces llevan a sitios de otras personas o empresas, con sus propias condiciones. Que aparezcan aquí no significa que los recomendemos.', 'Ads and links lead to sites of other people or companies, with their own terms. Their presence here does not mean that we recommend them.']],
      },
      {
        title: ['Cambios', 'Changes'],
        text: [['Podemos actualizar estos términos. La fecha de arriba indica la versión vigente.', 'We may update these terms. The date above shows the current version.']],
      },
    ],
  },
};
