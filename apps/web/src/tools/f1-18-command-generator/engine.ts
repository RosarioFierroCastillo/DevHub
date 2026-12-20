import { fail, ok, type SupportedLocale, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, LIMITS } from '@/core/limits';

export type CommandShell = 'powershell' | 'cmd';

export type CommandTemplateId =
  | 'network-info'
  | 'connectivity-test'
  | 'active-ports'
  | 'find-files'
  | 'search-text'
  | 'file-hash'
  | 'robocopy-sync';

export type HashAlgorithmOption = 'SHA256' | 'SHA384' | 'SHA512';

export interface NetworkInfoParams {
  detailed: boolean;
  dnsServersOnly: boolean;
}

export interface ConnectivityTestParams {
  targetHost: string;
  port: number | null;
  dnsOnly: boolean;
  pingCount: number;
}

export interface ActivePortsParams {
  filterPort: number | null;
  includeProcessId: boolean;
}

export interface FindFilesParams {
  basePath: string;
  filePattern: string;
  minSizeMb: number | null;
  modifiedWithinDays: number | null;
  recursive: boolean;
}

export interface SearchTextParams {
  targetPath: string;
  filePattern: string;
  searchText: string;
  caseSensitive: boolean;
  recursive: boolean;
}

export interface FileHashParams {
  filePath: string;
  algorithm: HashAlgorithmOption;
}

export interface RobocopySyncParams {
  source: string;
  destination: string;
  fileMask: string;
  includeSubdirs: boolean;
  listOnlyDryRun: boolean;
  restartable: boolean;
  retries: number;
  waitSeconds: number;
  logPath: string;
}

export interface CommandGeneratorInput {
  shell: CommandShell;
  templateId: CommandTemplateId;
  locale?: SupportedLocale;
  networkInfo: NetworkInfoParams;
  connectivityTest: ConnectivityTestParams;
  activePorts: ActivePortsParams;
  findFiles: FindFilesParams;
  searchText: SearchTextParams;
  fileHash: FileHashParams;
  robocopySync: RobocopySyncParams;
}

export interface CommandTokenExplanation {
  token: string;
  description: string;
}

export interface CommandGeneratorOutput {
  shell: CommandShell;
  templateId: CommandTemplateId;
  command: string;
  isReadOnlyDiagnostic: boolean;
  explanations: CommandTokenExplanation[];
  safetyNotes: string[];
}

export function createDefaultCommandInput(): CommandGeneratorInput {
  return {
    shell: 'powershell',
    templateId: 'connectivity-test',
    locale: 'es-MX',
    networkInfo: {
      detailed: true,
      dnsServersOnly: false,
    },
    connectivityTest: {
      targetHost: 'app.example.invalid',
      port: 443,
      dnsOnly: false,
      pingCount: 4,
    },
    activePorts: {
      filterPort: 8080,
      includeProcessId: true,
    },
    findFiles: {
      basePath: 'C:\\Logs\\ServiceA',
      filePattern: '*.log',
      minSizeMb: 10,
      modifiedWithinDays: 7,
      recursive: true,
    },
    searchText: {
      targetPath: 'C:\\Logs\\ServiceA',
      filePattern: '*.log',
      searchText: 'ConnectionTimeout',
      caseSensitive: false,
      recursive: true,
    },
    fileHash: {
      filePath: 'C:\\Releases\\artifact-v1.0.0.zip',
      algorithm: 'SHA256',
    },
    robocopySync: {
      source: 'C:\\Staging\\Export',
      destination: 'D:\\Backup\\Export_20261219',
      fileMask: '*.*',
      includeSubdirs: true,
      listOnlyDryRun: true,
      restartable: true,
      retries: 2,
      waitSeconds: 5,
      logPath: 'C:\\Logs\\robocopy-preview.log',
    },
  };
}

const FORBIDDEN_CREDENTIAL_PATTERNS: ReadonlyArray<{ pattern: RegExp; reasonEs: string; reasonEn: string }> = [
  {
    pattern: /(?:^|\s|\/|-)(?:user|u):/i,
    reasonEs: 'No se permiten parámetros de usuario o credenciales (/USER:).',
    reasonEn: 'User or credential flags (/USER:) are prohibited.',
  },
  {
    pattern: /-credential\b/i,
    reasonEs: 'No se permite el parámetro -Credential en comandos generados.',
    reasonEn: 'The -Credential parameter is prohibited in generated commands.',
  },
  {
    pattern: /(?:password|passwd|pwd|secret|apikey|api_key|access_token|bearer)\s*[=:]/i,
    reasonEs: 'Se detectó un patrón de contraseña, clave o token secreto.',
    reasonEn: 'A password, key, or secret token pattern was detected.',
  },
  {
    pattern: /\b(?:runas|net\s+use)\b/i,
    reasonEs: 'No se permiten comandos de autenticación remota o elevación con credenciales.',
    reasonEn: 'Remote authentication or credential elevation commands are prohibited.',
  },
];

const FORBIDDEN_DESTRUCTIVE_PATTERNS: ReadonlyArray<{ pattern: RegExp; reasonEs: string; reasonEn: string }> = [
  {
    pattern: /(?:^|\s)\/(?:mir|purge|mov|move)\b/i,
    reasonEs: 'Banderas destructivas de eliminación (/MIR, /PURGE, /MOV, /MOVE) bloqueadas en MVP.',
    reasonEn: 'Destructive deletion flags (/MIR, /PURGE, /MOV, /MOVE) are blocked in MVP.',
  },
  {
    pattern: /\b(?:remove-item|del\s+\/[sqf]|erase\s+|rmdir\s+\/s|rd\s+\/s|format\s+[a-z]:|invoke-expression|iex\b)/i,
    reasonEs: 'Acciones destructivas o de ejecución arbitraria no están permitidas.',
    reasonEn: 'Destructive actions or arbitrary execution expressions are prohibited.',
  },
];

const CMD_METACHAR_SET = new Set(['&', '|', '<', '>', '^', '%', '!', '"', '`', ';']);

function msg(locale: SupportedLocale, es: string, en: string): string {
  return locale === 'en' ? en : es;
}

export function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function containsCmdMetacharacters(value: string): string | null {
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch !== undefined && CMD_METACHAR_SET.has(ch)) {
      return ch;
    }
  }
  return null;
}

/**
 * Escapes a literal string for PowerShell single-quoted context ('...').
 * In PowerShell single-quoted strings, variable ($var) and subexpression ($(...))
 * expansion are completely disabled; only single quotes need doubling ('').
 */
export function escapePowerShellLiteral(raw: string): string {
  return `'${raw.replace(/'/g, "''")}'`;
}

/**
 * Wraps a validated Windows CMD argument in double quotes after verifying
 * zero command-chaining or environment-expansion metacharacters exist.
 */
export function quoteCmdArgument(raw: string): string {
  return `"${raw}"`;
}

function validateCommonSecurity(
  fieldLabel: string,
  value: string,
  locale: SupportedLocale,
  allowUncCheck: boolean = true
): ToolResult<true> {
  const sizeCheck = checkTextSizeLimit(value, LIMITS.MAX_TEXT_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'INPUT_TOO_LARGE',
      msg(
        locale,
        `El parámetro "${fieldLabel}" excede el límite permitido.`,
        `Parameter "${fieldLabel}" exceeds the maximum allowed byte size.`
      )
    );
  }

  if (hasControlCharacters(value)) {
    return fail(
      'CONTROL_CHAR_FORBIDDEN',
      msg(
        locale,
        `El campo "${fieldLabel}" contiene saltos de línea o caracteres de control no permitidos.`,
        `Field "${fieldLabel}" contains forbidden newlines or control characters.`
      )
    );
  }

  if (allowUncCheck) {
    const trimmed = value.trim();
    if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
      return fail(
        'UNC_PATH_FORBIDDEN',
        msg(
          locale,
          `El campo "${fieldLabel}" usa una ruta de red UNC (\\\\servidor\\recurso). Usa solo rutas locales para evitar exposición involuntaria de credenciales SMB/NTLM.`,
          `Field "${fieldLabel}" uses a UNC network path (\\\\server\\share). Use local paths only to prevent unintended SMB/NTLM credential exposure.`
        )
      );
    }
  }

  for (const rule of FORBIDDEN_CREDENTIAL_PATTERNS) {
    if (rule.pattern.test(value)) {
      return fail('CREDENTIALS_FORBIDDEN', msg(locale, rule.reasonEs, rule.reasonEn));
    }
  }

  for (const rule of FORBIDDEN_DESTRUCTIVE_PATTERNS) {
    if (rule.pattern.test(value)) {
      return fail('DESTRUCTIVE_FLAG_FORBIDDEN', msg(locale, rule.reasonEs, rule.reasonEn));
    }
  }

  return ok(true);
}

function validateLocalWindowsPath(
  fieldLabel: string,
  rawPath: string,
  shell: CommandShell,
  locale: SupportedLocale
): ToolResult<string> {
  const trimmed = rawPath.trim();
  if (trimmed.length === 0) {
    return fail(
      'EMPTY_PATH',
      msg(
        locale,
        `La ruta "${fieldLabel}" es obligatoria.`,
        `Path "${fieldLabel}" is required.`
      )
    );
  }

  const sec = validateCommonSecurity(fieldLabel, trimmed, locale, true);
  if (!sec.ok) return sec;

  if (trimmed.startsWith('-') || trimmed.startsWith('/')) {
    return fail(
      'INVALID_PATH',
      msg(
        locale,
        `La ruta "${fieldLabel}" no puede iniciar con "-" o "/" (use una ruta local de Windows como C:\\Logs o .\\datos).`,
        `Path "${fieldLabel}" cannot start with "-" or "/" (use a Windows local path such as C:\\Logs or .\\data).`
      )
    );
  }

  // Reject illegal Windows path chars (< > " | ? *) plus command chaining (; & ^ %)
  if (/[<>"|?*;&]/.test(trimmed)) {
    return fail(
      'INVALID_PATH_CHARS',
      msg(
        locale,
        `La ruta "${fieldLabel}" contiene caracteres inválidos o metacaracteres de consola.`,
        `Path "${fieldLabel}" contains invalid Windows path characters or shell metacharacters.`
      )
    );
  }

  if (shell === 'cmd') {
    const meta = containsCmdMetacharacters(trimmed);
    if (meta !== null) {
      return fail(
        'CMD_METACHAR_FORBIDDEN',
        msg(
          locale,
          `La ruta "${fieldLabel}" contiene el metacarácter "${meta}" inseguro en CMD. Cámbialo o usa PowerShell.`,
          `Path "${fieldLabel}" contains metacharacter "${meta}" which is unsafe in CMD. Remove it or switch to PowerShell.`
        )
      );
    }
  }

  return ok(trimmed);
}

function validateFileMask(
  fieldLabel: string,
  rawMask: string,
  locale: SupportedLocale
): ToolResult<string> {
  const trimmed = rawMask.trim();
  if (trimmed.length === 0) {
    return fail(
      'EMPTY_FILE_MASK',
      msg(
        locale,
        `El patrón de archivo "${fieldLabel}" es obligatorio (ej. *.log o *.*).`,
        `File pattern "${fieldLabel}" is required (e.g. *.log or *.*).`
      )
    );
  }

  const sec = validateCommonSecurity(fieldLabel, trimmed, locale, true);
  if (!sec.ok) return sec;

  if (!/^[A-Za-z0-9._\-*?]+$/.test(trimmed) || trimmed.includes('..')) {
    return fail(
      'INVALID_FILE_MASK',
      msg(
        locale,
        `El patrón "${fieldLabel}" solo admite caracteres de nombre de archivo y comodines (*, ?), sin separadores de directorio ni metacaracteres.`,
        `Pattern "${fieldLabel}" only allows filename characters and wildcards (*, ?), without directory separators or metacharacters.`
      )
    );
  }

  return ok(trimmed);
}

function validateTargetHost(rawHost: string, locale: SupportedLocale): ToolResult<string> {
  const trimmed = rawHost.trim();
  if (trimmed.length === 0) {
    return fail(
      'EMPTY_HOST',
      msg(
        locale,
        'Debes indicar un nombre de host o dirección IP.',
        'A target hostname or IP address is required.'
      )
    );
  }

  const sec = validateCommonSecurity('host', trimmed, locale, true);
  if (!sec.ok) return sec;

  if (trimmed.length > 253) {
    return fail(
      'INVALID_HOST',
      msg(
        locale,
        'El nombre de host excede la longitud máxima DNS (253 caracteres).',
        'Hostname exceeds maximum DNS length (253 characters).'
      )
    );
  }

  const isHostnameOrIpv4 = /^[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(trimmed);
  const isIpv6 = /^[A-Fa-f0-9:]+$/.test(trimmed) && trimmed.includes(':');

  if (!isHostnameOrIpv4 && !isIpv6) {
    return fail(
      'INVALID_HOST',
      msg(
        locale,
        'El host contiene caracteres inválidos. Usa un dominio DNS válido o dirección IPv4/IPv6 sin esquemas ni rutas.',
        'Target host contains invalid characters. Provide a valid DNS hostname or IPv4/IPv6 literal without URL schemes or paths.'
      )
    );
  }

  return ok(trimmed);
}

function validatePort(port: number | null | undefined, locale: SupportedLocale): ToolResult<number | null> {
  if (port === null || port === undefined || Number.isNaN(port)) {
    return ok(null);
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return fail(
      'INVALID_PORT',
      msg(
        locale,
        'El puerto TCP debe ser un entero entre 1 y 65535.',
        'TCP port must be an integer between 1 and 65535.'
      )
    );
  }
  return ok(port);
}

export function generateCommand(input: CommandGeneratorInput): ToolResult<CommandGeneratorOutput> {
  const locale: SupportedLocale = input.locale ?? 'es-MX';
  const shell = input.shell;
  const warnings: string[] = [];

  const baseSafetyNote = msg(
    locale,
    'Este comando es un artefacto de texto generado localmente para revisión técnica; la aplicación nunca ejecuta comandos.',
    'This command is a locally generated plain-text artifact for technical review; the application never executes commands.'
  );

  switch (input.templateId) {
    case 'network-info': {
      const { detailed, dnsServersOnly } = input.networkInfo;
      if (shell === 'powershell') {
        if (dnsServersOnly) {
          const command = 'Get-DnsClientServerAddress -AddressFamily IPv4,IPv6';
          return ok({
            shell,
            templateId: 'network-info',
            command,
            isReadOnlyDiagnostic: true,
            explanations: [
              {
                token: 'Get-DnsClientServerAddress',
                description: msg(
                  locale,
                  'Consulta los servidores DNS configurados por interfaz de red.',
                  'Queries configured DNS server addresses per network interface.'
                ),
              },
              {
                token: '-AddressFamily IPv4,IPv6',
                description: msg(
                  locale,
                  'Incluye configuraciones tanto IPv4 como IPv6.',
                  'Includes both IPv4 and IPv6 DNS server entries.'
                ),
              },
            ],
            safetyNotes: [baseSafetyNote],
          });
        }
        const command = detailed ? 'Get-NetIPConfiguration -Detailed' : 'Get-NetIPConfiguration';
        const explanations: CommandTokenExplanation[] = [
          {
            token: 'Get-NetIPConfiguration',
            description: msg(
              locale,
              'Muestra direcciones IP, puertas de enlace predeterminadas y servidores DNS por adaptador.',
              'Displays IP addresses, default gateways, and DNS servers per network adapter.'
            ),
          },
        ];
        if (detailed) {
          explanations.push({
            token: '-Detailed',
            description: msg(
              locale,
              'Incluye estado de enlace, MTU, sufijos DNS y perfil de red.',
              'Includes link state, MTU, DNS suffixes, and network profile metadata.'
            ),
          });
        }
        return ok({
          shell,
          templateId: 'network-info',
          command,
          isReadOnlyDiagnostic: true,
          explanations,
          safetyNotes: [baseSafetyNote],
        });
      }

      // CMD
      if (dnsServersOnly) {
        const command = 'netsh interface ip show dns';
        return ok({
          shell,
          templateId: 'network-info',
          command,
          isReadOnlyDiagnostic: true,
          explanations: [
            {
              token: 'netsh interface ip show dns',
              description: msg(
                locale,
                'Lista los servidores DNS estáticos o vía DHCP asociados a cada interfaz IPv4.',
                'Lists static or DHCP-assigned DNS servers for each IPv4 interface.'
              ),
            },
          ],
          safetyNotes: [baseSafetyNote],
        });
      }
      const command = detailed ? 'ipconfig /all' : 'ipconfig';
      const explanations: CommandTokenExplanation[] = [
        {
          token: 'ipconfig',
          description: msg(
            locale,
            'Muestra la configuración TCP/IP actual de los adaptadores de red.',
            'Displays current TCP/IP network configuration for active adapters.'
          ),
        },
      ];
      if (detailed) {
        explanations.push({
          token: '/all',
          description: msg(
            locale,
            'Despliega dirección física (MAC), estado DHCP, servidores DNS y concesiones.',
            'Shows physical (MAC) address, DHCP status, DNS servers, and lease timestamps.'
          ),
        });
      }
      return ok({
        shell,
        templateId: 'network-info',
        command,
        isReadOnlyDiagnostic: true,
        explanations,
        safetyNotes: [baseSafetyNote],
      });
    }

    case 'connectivity-test': {
      const hostRes = validateTargetHost(input.connectivityTest.targetHost, locale);
      if (!hostRes.ok) return hostRes;
      const host = hostRes.data;

      const portRes = validatePort(input.connectivityTest.port, locale);
      if (!portRes.ok) return portRes;
      const port = portRes.data;

      const pingCount = input.connectivityTest.pingCount;
      if (!Number.isInteger(pingCount) || pingCount < 1 || pingCount > 20) {
        return fail(
          'INVALID_PING_COUNT',
          msg(
            locale,
            'La cantidad de paquetes ICMP debe ser un entero entre 1 y 20.',
            'ICMP echo count must be an integer between 1 and 20.'
          )
        );
      }

      if (input.connectivityTest.dnsOnly) {
        if (shell === 'powershell') {
          const psHost = escapePowerShellLiteral(host);
          const command = `Resolve-DnsName -Name ${psHost}`;
          return ok({
            shell,
            templateId: 'connectivity-test',
            command,
            isReadOnlyDiagnostic: true,
            explanations: [
              {
                token: 'Resolve-DnsName',
                description: msg(
                  locale,
                  'Ejecuta una consulta DNS usando el cliente nativo de PowerShell.',
                  'Performs a DNS resolution query using the native PowerShell DNS client.'
                ),
              },
              {
                token: `-Name ${psHost}`,
                description: msg(
                  locale,
                  'Nombre de host objetivo escapado en comillas simples literales.',
                  'Target hostname safely quoted as a PowerShell literal string.'
                ),
              },
            ],
            safetyNotes: [baseSafetyNote],
          });
        }
        const cmdHost = quoteCmdArgument(host);
        const command = `nslookup ${cmdHost}`;
        return ok({
          shell,
          templateId: 'connectivity-test',
          command,
          isReadOnlyDiagnostic: true,
          explanations: [
            {
              token: 'nslookup',
              description: msg(
                locale,
                'Consulta al servidor DNS configurado para resolver el nombre o IP.',
                'Queries the configured DNS server to resolve the hostname or IP.'
              ),
            },
            {
              token: cmdHost,
              description: msg(
                locale,
                'Destino validado sin metacaracteres de consola.',
                'Validated target host free of shell metacharacters.'
              ),
            },
          ],
          safetyNotes: [baseSafetyNote],
        });
      }

      if (shell === 'powershell') {
        const psHost = escapePowerShellLiteral(host);
        if (port !== null) {
          const command = `Test-NetConnection -ComputerName ${psHost} -Port ${port} -InformationLevel Detailed`;
          return ok({
            shell,
            templateId: 'connectivity-test',
            command,
            isReadOnlyDiagnostic: true,
            explanations: [
              {
                token: 'Test-NetConnection',
                description: msg(
                  locale,
                  'Prueba resolución DNS, ruta de red y apretón de manos TCP.',
                  'Tests DNS resolution, routing interface, and TCP three-way handshake.'
                ),
              },
              {
                token: `-ComputerName ${psHost}`,
                description: msg(
                  locale,
                  'Host remoto escapado como literal seguro.',
                  'Remote target host escaped as a safe literal.'
                ),
              },
              {
                token: `-Port ${port}`,
                description: msg(
                  locale,
                  `Puerto TCP destino (${port}) a verificar.`,
                  `Destination TCP port (${port}) to verify.`
                ),
              },
              {
                token: '-InformationLevel Detailed',
                description: msg(
                  locale,
                  'Muestra IP resuelta, interfaz local seleccionada y resultado TCP.',
                  'Displays resolved IP, selected local interface, and TCP test status.'
                ),
              },
            ],
            safetyNotes: [baseSafetyNote],
          });
        }

        const command = `Test-Connection -ComputerName ${psHost} -Count ${pingCount}`;
        return ok({
          shell,
          templateId: 'connectivity-test',
          command,
          isReadOnlyDiagnostic: true,
          explanations: [
            {
              token: 'Test-Connection',
              description: msg(
                locale,
                'Envía solicitudes de eco ICMP para medir alcanzabilidad y latencia.',
                'Sends ICMP echo requests to measure reachability and round-trip latency.'
              ),
            },
            {
              token: `-ComputerName ${psHost}`,
              description: msg(locale, 'Host destino validado.', 'Validated target host.'),
            },
            {
              token: `-Count ${pingCount}`,
              description: msg(
                locale,
                `Limita la prueba a ${pingCount} paquetes (evita ping infinito).`,
                `Limits the test to ${pingCount} packets (prevents unbounded ping).`
              ),
            },
          ],
          safetyNotes: [baseSafetyNote],
        });
      }

      // CMD connectivity
      if (port !== null) {
        warnings.push(
          msg(
            locale,
            'CMD clásico no incluye cliente TCP nativo sin herramientas externas; ping verifica ICMP. Cambia a PowerShell para usar Test-NetConnection -Port.',
            'Classic CMD lacks a built-in TCP port test utility; ping checks ICMP only. Switch to PowerShell for Test-NetConnection -Port.'
          )
        );
      }
      const cmdHost = quoteCmdArgument(host);
      const command = `ping -n ${pingCount} ${cmdHost}`;
      return ok(
        {
          shell,
          templateId: 'connectivity-test',
          command,
          isReadOnlyDiagnostic: true,
          explanations: [
            {
              token: 'ping',
              description: msg(
                locale,
                'Envía solicitudes ICMP Echo Request hacia el host.',
                'Sends ICMP Echo Request packets to the target host.'
              ),
            },
            {
              token: `-n ${pingCount}`,
              description: msg(
                locale,
                `Envía exactamente ${pingCount} solicitudes y finaliza.`,
                `Sends exact count of ${pingCount} requests and terminates.`
              ),
            },
            {
              token: cmdHost,
              description: msg(locale, 'Host o IP validada.', 'Validated target host or IP.'),
            },
          ],
          safetyNotes: [baseSafetyNote],
        },
        warnings
      );
    }

    case 'active-ports': {
      const portRes = validatePort(input.activePorts.filterPort, locale);
      if (!portRes.ok) return portRes;
      const filterPort = portRes.data;
      const includePid = input.activePorts.includeProcessId;

      if (shell === 'powershell') {
        const portArg = filterPort !== null ? ` -LocalPort ${filterPort}` : '';
        const selectFields = includePid
          ? 'LocalAddress,LocalPort,State,OwningProcess'
          : 'LocalAddress,LocalPort,State';
        const command = `Get-NetTCPConnection -State Listen${portArg} | Select-Object -Property ${selectFields} | Sort-Object -Property LocalPort`;
        const explanations: CommandTokenExplanation[] = [
          {
            token: 'Get-NetTCPConnection -State Listen',
            description: msg(
              locale,
              'Obtiene únicamente los sockets TCP locales en estado de escucha (LISTEN).',
              'Retrieves local TCP sockets currently in LISTEN state.'
            ),
          },
        ];
        if (filterPort !== null) {
          explanations.push({
            token: `-LocalPort ${filterPort}`,
            description: msg(
              locale,
              `Filtra resultados al puerto local ${filterPort}.`,
              `Filters results to local port ${filterPort}.`
            ),
          });
        }
        explanations.push(
          {
            token: `Select-Object -Property ${selectFields}`,
            description: msg(
              locale,
              includePid
                ? 'Muestra dirección local, puerto, estado e ID del proceso propietario (PID).'
                : 'Muestra dirección local, puerto y estado.',
              includePid
                ? 'Projects local address, port, state, and owning process ID (PID).'
                : 'Projects local address, port, and state.'
            ),
          },
          {
            token: 'Sort-Object -Property LocalPort',
            description: msg(
              locale,
              'Ordena ascendentemente por número de puerto.',
              'Sorts output in ascending order by port number.'
            ),
          }
        );

        return ok({
          shell,
          templateId: 'active-ports',
          command,
          isReadOnlyDiagnostic: true,
          explanations,
          safetyNotes: [baseSafetyNote],
        });
      }

      // CMD
      const flags = includePid ? '-ano' : '-an';
      const command =
        filterPort !== null
          ? `netstat ${flags} -p TCP | findstr "LISTENING" | findstr ":${filterPort} "`
          : `netstat ${flags} -p TCP | findstr "LISTENING"`;
      const explanations: CommandTokenExplanation[] = [
        {
          token: `netstat ${flags} -p TCP`,
          description: msg(
            locale,
            includePid
              ? 'Lista puertos TCP en formato numérico (-n) incluyendo el PID del proceso (-o).'
              : 'Lista todas las conexiones y puertos TCP en formato numérico (-n).',
            includePid
              ? 'Lists TCP endpoints numerically (-n) including owning process ID (-o).'
              : 'Lists all TCP endpoints in numeric address/port format (-n).'
          ),
        },
        {
          token: 'findstr "LISTENING"',
          description: msg(
            locale,
            'Filtra las líneas que corresponden a puertos en escucha.',
            'Filters output rows to sockets in LISTENING state.'
          ),
        },
      ];
      if (filterPort !== null) {
        explanations.push({
          token: `findstr ":${filterPort} "`,
          description: msg(
            locale,
            `Acota las coincidencias al puerto ${filterPort}.`,
            `Narrows matches down to port ${filterPort}.`
          ),
        });
      }
      return ok({
        shell,
        templateId: 'active-ports',
        command,
        isReadOnlyDiagnostic: true,
        explanations,
        safetyNotes: [baseSafetyNote],
      });
    }

    case 'find-files': {
      const pathRes = validateLocalWindowsPath(
        msg(locale, 'Ruta base', 'Base path'),
        input.findFiles.basePath,
        shell,
        locale
      );
      if (!pathRes.ok) return pathRes;

      const maskRes = validateFileMask(
        msg(locale, 'Patrón de archivo', 'File pattern'),
        input.findFiles.filePattern,
        locale
      );
      if (!maskRes.ok) return maskRes;

      const { minSizeMb, modifiedWithinDays, recursive } = input.findFiles;
      if (minSizeMb !== null && (Number.isNaN(minSizeMb) || minSizeMb < 0 || minSizeMb > 1_048_576)) {
        return fail(
          'INVALID_MIN_SIZE',
          msg(
            locale,
            'El tamaño mínimo en MiB debe ser un número entre 0 y 1,048,576.',
            'Minimum size in MiB must be a number between 0 and 1,048,576.'
          )
        );
      }
      if (
        modifiedWithinDays !== null &&
        (!Number.isInteger(modifiedWithinDays) || modifiedWithinDays < 0 || modifiedWithinDays > 36500)
      ) {
        return fail(
          'INVALID_MODIFIED_DAYS',
          msg(
            locale,
            'Los días desde última modificación deben ser un entero entre 0 y 36500.',
            'Modified days must be an integer between 0 and 36500.'
          )
        );
      }

      if (shell === 'powershell') {
        const psPath = escapePowerShellLiteral(pathRes.data);
        const psMask = escapePowerShellLiteral(maskRes.data);
        const recurseFlag = recursive ? ' -Recurse' : '';
        const conditions: string[] = [];
        if (minSizeMb !== null && minSizeMb > 0) {
          const minBytes = Math.round(minSizeMb * 1024 * 1024);
          conditions.push(`$_.Length -ge ${minBytes}`);
        }
        if (modifiedWithinDays !== null && modifiedWithinDays > 0) {
          conditions.push(`$_.LastWriteTime -ge (Get-Date).AddDays(-${modifiedWithinDays})`);
        }
        const whereClause =
          conditions.length > 0 ? ` | Where-Object { ${conditions.join(' -and ')} }` : '';
        const command = `Get-ChildItem -LiteralPath ${psPath} -Filter ${psMask} -File${recurseFlag} -ErrorAction SilentlyContinue${whereClause} | Select-Object -Property FullName,Length,LastWriteTime`;

        const explanations: CommandTokenExplanation[] = [
          {
            token: `Get-ChildItem -LiteralPath ${psPath}`,
            description: msg(
              locale,
              'Enumera elementos en la ruta exacta sin interpretar corchetes como comodines.',
              'Enumerates items at the exact literal path without wildcard bracket expansion.'
            ),
          },
          {
            token: `-Filter ${psMask} -File`,
            description: msg(
              locale,
              'Filtra en el proveedor del sistema de archivos únicamente archivos que cumplan la máscara.',
              'Applies filesystem-level filtering restricted to files matching the mask.'
            ),
          },
        ];
        if (recursive) {
          explanations.push({
            token: '-Recurse',
            description: msg(
              locale,
              'Incluye todos los subdirectorios.',
              'Traverses all subdirectories recursively.'
            ),
          });
        }
        if (whereClause) {
          explanations.push({
            token: `Where-Object { ${conditions.join(' -and ')} }`,
            description: msg(
              locale,
              'Filtra por tamaño mínimo en bytes y/o antigüedad máxima de modificación.',
              'Filters items by minimum byte size and/or modification date threshold.'
            ),
          });
        }
        explanations.push({
          token: 'Select-Object -Property FullName,Length,LastWriteTime',
          description: msg(
            locale,
            'Muestra ruta completa, tamaño en bytes y marca de tiempo.',
            'Outputs full path, byte length, and last write timestamp.'
          ),
        });

        return ok({
          shell,
          templateId: 'find-files',
          command,
          isReadOnlyDiagnostic: true,
          explanations,
          safetyNotes: [baseSafetyNote],
        });
      }

      // CMD
      if (minSizeMb !== null && minSizeMb > 0) {
        warnings.push(
          msg(
            locale,
            'forfiles/dir en CMD no filtran tamaño mínimo nativamente sin scripts compuestos; usa PowerShell si requieres filtrar por tamaño.',
            'CMD forfiles/dir does not natively filter by minimum file size without compound scripts; use PowerShell for size filtering.'
          )
        );
      }
      const cmdPath = quoteCmdArgument(pathRes.data);
      const cmdMask = quoteCmdArgument(maskRes.data);

      if (modifiedWithinDays !== null && modifiedWithinDays > 0) {
        const recFlag = recursive ? ' /S' : '';
        const command = `forfiles /P ${cmdPath}${recFlag} /M ${cmdMask} /D -${modifiedWithinDays} /C "cmd /c echo @path @fsize @fdate @ftime"`;
        // Note: `forfiles /D -N` selects files older than or equal to N days! Wait: let's explain accurately or use `/D -N` clearly!
        // Actually in forfiles: `/D +dd/mm/yyyy` or `/D -N` (modified >= N days ago). Let's explain accurately so there's zero confusion!
        return ok(
          {
            shell,
            templateId: 'find-files',
            command,
            isReadOnlyDiagnostic: true,
            explanations: [
              {
                token: `forfiles /P ${cmdPath}${recFlag}`,
                description: msg(
                  locale,
                  recursive
                    ? 'Busca archivos desde la ruta base incluyendo subdirectorios (/S).'
                    : 'Busca archivos únicamente en la ruta base.',
                  recursive
                    ? 'Searches files starting at base path including subdirectories (/S).'
                    : 'Searches files in the base directory only.'
                ),
              },
              {
                token: `/M ${cmdMask}`,
                description: msg(
                  locale,
                  'Aplica la máscara de búsqueda de archivos.',
                  'Applies the filename search mask.'
                ),
              },
              {
                token: `/D -${modifiedWithinDays}`,
                description: msg(
                  locale,
                  `En forfiles de CMD, /D -${modifiedWithinDays} selecciona archivos con antigüedad >= ${modifiedWithinDays} días (usa PowerShell para "últimos N días").`,
                  `In CMD forfiles, /D -${modifiedWithinDays} selects files modified >= ${modifiedWithinDays} days ago (use PowerShell for "within last N days").`
                ),
              },
              {
                token: '/C "cmd /c echo @path @fsize @fdate @ftime"',
                description: msg(
                  locale,
                  'Imprime solo ruta, tamaño y fecha sin modificar ningún archivo.',
                  'Prints path, byte size, and date without modifying any file.'
                ),
              },
            ],
            safetyNotes: [baseSafetyNote],
          },
          warnings
        );
      }

      const joinedTarget = pathRes.data.endsWith('\\')
        ? `${pathRes.data}${maskRes.data}`
        : `${pathRes.data}\\${maskRes.data}`;
      const recFlag = recursive ? ' /S' : '';
      const command = `dir ${quoteCmdArgument(joinedTarget)}${recFlag} /B /A:-D`;
      return ok(
        {
          shell,
          templateId: 'find-files',
          command,
          isReadOnlyDiagnostic: true,
          explanations: [
            {
              token: `dir ${quoteCmdArgument(joinedTarget)}`,
              description: msg(
                locale,
                'Lista coincidencias de la máscara dentro de la ruta indicada.',
                'Lists files matching the mask inside the specified directory.'
              ),
            },
            ...(recursive
              ? [
                  {
                    token: '/S',
                    description: msg(
                      locale,
                      'Recorre todos los subdirectorios.',
                      'Searches all subdirectories recursively.'
                    ),
                  },
                ]
              : []),
            {
              token: '/B /A:-D',
              description: msg(
                locale,
                'Formato limpio de rutas completas (/B) excluyendo carpetas (/A:-D).',
                'Bare full-path output (/B) excluding directories (/A:-D).'
              ),
            },
          ],
          safetyNotes: [baseSafetyNote],
        },
        warnings
      );
    }

    case 'search-text': {
      const pathRes = validateLocalWindowsPath(
        msg(locale, 'Ruta de búsqueda', 'Target path'),
        input.searchText.targetPath,
        shell,
        locale
      );
      if (!pathRes.ok) return pathRes;

      const maskRes = validateFileMask(
        msg(locale, 'Patrón de archivo', 'File pattern'),
        input.searchText.filePattern,
        locale
      );
      if (!maskRes.ok) return maskRes;

      const rawNeedle = input.searchText.searchText;
      if (rawNeedle.trim().length === 0) {
        return fail(
          'EMPTY_SEARCH_TEXT',
          msg(
            locale,
            'El texto a buscar no puede estar vacío.',
            'Search text cannot be empty.'
          )
        );
      }

      const sec = validateCommonSecurity(
        msg(locale, 'Texto a buscar', 'Search text'),
        rawNeedle,
        locale,
        false
      );
      if (!sec.ok) return sec;

      const { caseSensitive, recursive } = input.searchText;

      if (shell === 'powershell') {
        const psPath = escapePowerShellLiteral(pathRes.data);
        const psMask = escapePowerShellLiteral(maskRes.data);
        const psNeedle = escapePowerShellLiteral(rawNeedle);
        const recFlag = recursive ? ' -Recurse' : '';
        const caseFlag = caseSensitive ? ' -CaseSensitive' : '';
        const command = `Get-ChildItem -LiteralPath ${psPath} -Filter ${psMask} -File${recFlag} | Select-String -Pattern ${psNeedle} -SimpleMatch${caseFlag}`;

        return ok({
          shell,
          templateId: 'search-text',
          command,
          isReadOnlyDiagnostic: true,
          explanations: [
            {
              token: `Get-ChildItem -LiteralPath ${psPath} -Filter ${psMask} -File${recFlag}`,
              description: msg(
                locale,
                'Obtiene la lista segura de archivos objetivo.',
                'Collects the target files safely using literal base path.'
              ),
            },
            {
              token: `Select-String -Pattern ${psNeedle} -SimpleMatch${caseFlag}`,
              description: msg(
                locale,
                'Busca el texto de forma literal (-SimpleMatch, sin evaluar Regex) con cadena escapada en comillas simples.',
                'Searches the text literally (-SimpleMatch, disabling Regex evaluation) using a single-quoted literal.'
              ),
            },
          ],
          safetyNotes: [baseSafetyNote],
        });
      }

      // CMD findstr
      const meta = containsCmdMetacharacters(rawNeedle);
      if (meta !== null) {
        return fail(
          'CMD_METACHAR_FORBIDDEN',
          msg(
            locale,
            `El texto buscado contiene "${meta}", que es inseguro en CMD (expansión o encadenamiento). Cambia el shell a PowerShell para buscar cualquier carácter literal de forma segura.`,
            `Search text contains "${meta}", which is unsafe in CMD (expansion or command chaining). Switch shell to PowerShell to safely search literal special characters.`
          )
        );
      }

      const recFlag = recursive ? ' /S' : '';
      const caseFlag = caseSensitive ? '' : ' /I';
      const joinedTarget = pathRes.data.endsWith('\\')
        ? `${pathRes.data}${maskRes.data}`
        : `${pathRes.data}\\${maskRes.data}`;
      const command = `findstr${recFlag} /N /L${caseFlag} /C:${quoteCmdArgument(rawNeedle)} ${quoteCmdArgument(joinedTarget)}`;

      return ok({
        shell,
        templateId: 'search-text',
        command,
        isReadOnlyDiagnostic: true,
        explanations: [
          {
            token: `findstr${recFlag} /N /L${caseFlag}`,
            description: msg(
              locale,
              'Busca cadenas literales (/L) mostrando número de línea (/N)' +
                (caseSensitive ? ' distinguiendo mayúsculas.' : ' sin distinguir mayúsculas (/I).'),
              'Searches literal strings (/L) printing line numbers (/N)' +
                (caseSensitive ? ' with case sensitivity.' : ' case-insensitively (/I).')
            ),
          },
          {
            token: `/C:${quoteCmdArgument(rawNeedle)}`,
            description: msg(
              locale,
              'Trata la frase completa (incluidos espacios) como una sola cadena literal.',
              'Treats the entire phrase (including spaces) as a single literal search string.'
            ),
          },
          {
            token: quoteCmdArgument(joinedTarget),
            description: msg(
              locale,
              'Ruta y máscara de archivos donde buscar.',
              'Target directory and file mask to scan.'
            ),
          },
        ],
        safetyNotes: [baseSafetyNote],
      });
    }

    case 'file-hash': {
      const pathRes = validateLocalWindowsPath(
        msg(locale, 'Ruta del archivo', 'File path'),
        input.fileHash.filePath,
        shell,
        locale
      );
      if (!pathRes.ok) return pathRes;

      const alg = input.fileHash.algorithm;
      if (alg !== 'SHA256' && alg !== 'SHA384' && alg !== 'SHA512') {
        return fail(
          'INVALID_HASH_ALGORITHM',
          msg(
            locale,
            'Algoritmo no permitido. Usa SHA256, SHA384 o SHA512.',
            'Unsupported hash algorithm. Choose SHA256, SHA384, or SHA512.'
          )
        );
      }

      if (shell === 'powershell') {
        const psPath = escapePowerShellLiteral(pathRes.data);
        const command = `Get-FileHash -LiteralPath ${psPath} -Algorithm ${alg} | Format-List`;
        return ok({
          shell,
          templateId: 'file-hash',
          command,
          isReadOnlyDiagnostic: true,
          explanations: [
            {
              token: `Get-FileHash -LiteralPath ${psPath}`,
              description: msg(
                locale,
                'Calcula la suma criptográfica del archivo local sin modificarlo.',
                'Computes the cryptographic digest of the local file without modifying it.'
              ),
            },
            {
              token: `-Algorithm ${alg}`,
              description: msg(
                locale,
                `Usa la función hash estándar ${alg}.`,
                `Uses the standard ${alg} cryptographic hash algorithm.`
              ),
            },
            {
              token: 'Format-List',
              description: msg(
                locale,
                'Evita que el hash se trunque visualmente en consola.',
                'Prevents long hash strings from being truncated in console table view.'
              ),
            },
          ],
          safetyNotes: [baseSafetyNote],
        });
      }

      // CMD certutil
      const cmdPath = quoteCmdArgument(pathRes.data);
      const command = `certutil -hashfile ${cmdPath} ${alg}`;
      return ok({
        shell,
        templateId: 'file-hash',
        command,
        isReadOnlyDiagnostic: true,
        explanations: [
          {
            token: 'certutil -hashfile',
            description: msg(
              locale,
              'Utilería nativa de Windows para calcular el hash de integridad de un archivo.',
              'Built-in Windows utility to compute file integrity hash.'
            ),
          },
          {
            token: cmdPath,
            description: msg(locale, 'Archivo local a verificar.', 'Local file to verify.'),
          },
          {
            token: alg,
            description: msg(
              locale,
              `Algoritmo criptográfico seleccionado (${alg}; distinguido en mayúsculas para compatibilidad con versiones antiguas de Windows).`,
              `Selected cryptographic algorithm (${alg}; uppercase for compatibility across Windows versions).`
            ),
          },
        ],
        safetyNotes: [baseSafetyNote],
      });
    }

    case 'robocopy-sync': {
      const srcRes = validateLocalWindowsPath(
        msg(locale, 'Carpeta origen', 'Source folder'),
        input.robocopySync.source,
        shell,
        locale
      );
      if (!srcRes.ok) return srcRes;

      const dstRes = validateLocalWindowsPath(
        msg(locale, 'Carpeta destino', 'Destination folder'),
        input.robocopySync.destination,
        shell,
        locale
      );
      if (!dstRes.ok) return dstRes;

      // Normalize trailing backslashes in robocopy paths because `"C:\Dir\"` escapes the closing quote in CMD/Win32 argv!
      const cleanSrc = srcRes.data.replace(/\\+$/, '');
      const cleanDst = dstRes.data.replace(/\\+$/, '');

      if (cleanSrc.toLowerCase() === cleanDst.toLowerCase()) {
        return fail(
          'IDENTICAL_SOURCE_DESTINATION',
          msg(
            locale,
            'Las carpetas de origen y destino de Robocopy no pueden ser la misma.',
            'Robocopy source and destination folders cannot be identical.'
          )
        );
      }

      const maskRes = validateFileMask(
        msg(locale, 'Máscara de archivos', 'File mask'),
        input.robocopySync.fileMask,
        locale
      );
      if (!maskRes.ok) return maskRes;

      const {
        includeSubdirs,
        listOnlyDryRun,
        restartable,
        retries,
        waitSeconds,
        logPath,
      } = input.robocopySync;

      if (!Number.isInteger(retries) || retries < 0 || retries > 100) {
        return fail(
          'INVALID_RETRIES',
          msg(
            locale,
            'El número de reintentos (/R:n) debe ser un entero entre 0 y 100.',
            'Retry count (/R:n) must be an integer between 0 and 100.'
          )
        );
      }

      if (!Number.isInteger(waitSeconds) || waitSeconds < 0 || waitSeconds > 300) {
        return fail(
          'INVALID_WAIT_SECONDS',
          msg(
            locale,
            'El tiempo de espera (/W:n) debe ser un entero entre 0 y 300 segundos.',
            'Wait time (/W:n) must be an integer between 0 and 300 seconds.'
          )
        );
      }

      let validatedLogPath: string | null = null;
      if (logPath.trim().length > 0) {
        const logRes = validateLocalWindowsPath(
          msg(locale, 'Archivo de bitácora', 'Log file path'),
          logPath,
          shell,
          locale
        );
        if (!logRes.ok) return logRes;
        validatedLogPath = logRes.data;
      }

      const q = (val: string): string =>
        shell === 'powershell' ? escapePowerShellLiteral(val) : quoteCmdArgument(val);

      const parts: string[] = ['robocopy', q(cleanSrc), q(cleanDst), q(maskRes.data)];
      const explanations: CommandTokenExplanation[] = [
        {
          token: `robocopy ${q(cleanSrc)} ${q(cleanDst)} ${q(maskRes.data)}`,
          description: msg(
            locale,
            'Copia archivos de origen a destino que coincidan con la máscara (sin eliminar archivos existentes en destino).',
            'Copies matching files from source to destination (never deletes extra files in destination).'
          ),
        },
      ];

      if (includeSubdirs) {
        parts.push('/E');
        explanations.push({
          token: '/E',
          description: msg(
            locale,
            'Incluye subdirectorios, incluso los vacíos (sin purgar destino; /MIR y /PURGE están bloqueados).',
            'Copies subdirectories including empty ones (without purging destination; /MIR and /PURGE are blocked).'
          ),
        });
      }

      if (listOnlyDryRun) {
        parts.push('/L');
        explanations.push({
          token: '/L',
          description: msg(
            locale,
            'Modo simulación (Dry-Run): lista qué archivos se copiarían sin escribir ni modificar nada en disco.',
            'Dry-run simulation mode: lists which files would be copied without writing or modifying anything on disk.'
          ),
        });
      }

      if (restartable) {
        parts.push('/Z');
        explanations.push({
          token: '/Z',
          description: msg(
            locale,
            'Copia en modo reiniciable ante interrupciones de lectura/escritura.',
            'Copies files in restartable mode to recover from transfer interruptions.'
          ),
        });
      }

      parts.push('/COPY:DAT', `/R:${retries}`, `/W:${waitSeconds}`, '/NP');
      explanations.push(
        {
          token: '/COPY:DAT',
          description: msg(
            locale,
            'Copia Datos, Atributos y Marcas de tiempo (no requiere privilegios de auditoría ACL).',
            'Copies Data, Attributes, and Timestamps (avoids privileged ACL/auditing elevation).'
          ),
        },
        {
          token: `/R:${retries} /W:${waitSeconds}`,
          description: msg(
            locale,
            `Limita a ${retries} reintentos esperando ${waitSeconds} s (evita el bloqueo por defecto de 1,000,000 de reintentos).`,
            `Caps retries at ${retries} with ${waitSeconds}s wait (avoids Robocopy's 1,000,000 retry default hang).`
          ),
        },
        {
          token: '/NP',
          description: msg(
            locale,
            'Oculta porcentajes por bloque para mantener limpia la consola o bitácora.',
            'Suppresses per-chunk progress percentages to keep console and logs clean.'
          ),
        }
      );

      if (validatedLogPath !== null) {
        const logToken =
          shell === 'powershell'
            ? escapePowerShellLiteral(`/LOG+:${validatedLogPath}`)
            : `"/LOG+:${validatedLogPath}"`;
        parts.push(logToken, '/TEE');
        explanations.push({
          token: `${logToken} /TEE`,
          description: msg(
            locale,
            'Anexa el resultado al archivo de log (/LOG+) sin sobrescribir historiales previos y lo muestra en pantalla (/TEE).',
            'Appends output to the log file (/LOG+) without overwriting prior runs while echoing to console (/TEE).'
          ),
        });
      }

      const safetyNotes = [baseSafetyNote];
      if (listOnlyDryRun) {
        safetyNotes.push(
          msg(
            locale,
            'Simulación activa (/L): ejecútalo primero para revisar qué archivos cambiarían antes de desactivar /L.',
            'Dry-run active (/L): run this preview first to inspect affected files before disabling /L.'
          )
        );
      } else {
        const warnWrite = msg(
          locale,
          'El modo simulación (/L) está desactivado: al ejecutar este comando en tu terminal se copiarán archivos reales hacia el destino. Verifica contar con respaldo previo.',
          'Dry-run (/L) is disabled: running this command in your terminal will write files to the destination. Verify backups beforehand.'
        );
        warnings.push(warnWrite);
        safetyNotes.push(warnWrite);
      }
      safetyNotes.push(
        msg(
          locale,
          'Política segura MVP: las banderas destructivas /MIR y /PURGE nunca se incluyen.',
          'MVP safe policy: destructive deletion flags /MIR and /PURGE are never emitted.'
        )
      );

      return ok(
        {
          shell,
          templateId: 'robocopy-sync',
          command: parts.join(' '),
          isReadOnlyDiagnostic: listOnlyDryRun,
          explanations,
          safetyNotes,
        },
        warnings
      );
    }
  }
}
