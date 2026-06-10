/**
 * @typedef {Object} ScanPreset
 * @property {string} id
 * @property {string} label
 * @property {string} targets
 * @property {string} [description]
 */

/**
 * Quick-load scan target presets.
 * @type {Array<{ category: string, items: ScanPreset[] }>}
 */
export const SCAN_PRESETS = [
  {
    category: 'LAN Subnets',
    items: [
      { id: 'lan-192-1-24', label: '192.168.1.0/24', targets: '192.168.1.0/24', description: 'Typical home router subnet' },
      { id: 'lan-192-0-24', label: '192.168.0.0/24', targets: '192.168.0.0/24', description: 'Alternate home subnet' },
      { id: 'lan-10-0-24', label: '10.0.0.0/24', targets: '10.0.0.0/24', description: 'Private Class A slice' },
      { id: 'lan-172-16-24', label: '172.16.0.0/24', targets: '172.16.0.0/24', description: 'Private Class B slice' },
      { id: 'lan-192-1-28', label: '192.168.1.0/28', targets: '192.168.1.0/28', description: 'Small lab subnet (16 hosts)' },
    ],
  },
  {
    category: 'Gateways & Devices',
    items: [
      { id: 'gw-192-1-1', label: '192.168.1.1', targets: '192.168.1.1', description: 'Common home gateway' },
      { id: 'gw-192-0-1', label: '192.168.0.1', targets: '192.168.0.1', description: 'Alternate gateway' },
      { id: 'gw-10-0-1', label: '10.0.0.1', targets: '10.0.0.1', description: '10.x gateway' },
      { id: 'gw-loopback', label: '127.0.0.1', targets: '127.0.0.1', description: 'Loopback' },
    ],
  },
  {
    category: 'IP Ranges',
    items: [
      { id: 'range-192-1-100', label: '192.168.1.1–100', targets: '192.168.1.1-192.168.1.100', description: 'DHCP range scan' },
      { id: 'range-192-1-50', label: '192.168.1.1–50', targets: '192.168.1.1-192.168.1.50', description: 'Quick local sweep' },
      { id: 'range-10-0-50', label: '10.0.0.1–50', targets: '10.0.0.1-10.0.0.50', description: '10.x device sweep' },
    ],
  },
  {
    category: 'Public',
    items: [
      { id: 'pub-dns', label: 'DNS servers', targets: '8.8.8.8\n1.1.1.1\n9.9.9.9', description: 'Google, Cloudflare, Quad9' },
      { id: 'pub-web', label: 'Web hosts', targets: 'example.com\ngoogle.com\ncloudflare.com', description: 'Public HTTP checks' },
      { id: 'pub-github', label: 'GitHub', targets: 'https://github.com', description: 'HTTPS endpoint' },
    ],
  },
];

/** @type {Map<string, ScanPreset>} */
export const PRESET_BY_ID = new Map(
  SCAN_PRESETS.flatMap((g) => g.items).map((item) => [item.id, item])
);

/**
 * @typedef {Object} PortPreset
 * @property {string} id
 * @property {string} label
 * @property {string} ports
 * @property {string} [description]
 */

/**
 * Port scan presets.
 * @type {Array<{ category: string, items: PortPreset[] }>}
 */
export const PORT_PRESETS = [
  {
    category: 'Common',
    items: [
      {
        id: 'ports-top10',
        label: 'Top 10',
        ports: '22,80,443,3389,445,3306,8080,8443,21,25',
        description: 'Most commonly probed ports',
      },
      {
        id: 'ports-web',
        label: 'Web',
        ports: '80,443,8080,8443,8000,8888',
        description: 'HTTP / HTTPS services',
      },
      {
        id: 'ports-remote',
        label: 'Remote Access',
        ports: '22,23,3389,5900',
        description: 'SSH, Telnet, RDP, VNC',
      },
    ],
  },
  {
    category: 'Services',
    items: [
      {
        id: 'ports-mail',
        label: 'Mail',
        ports: '25,110,143,465,587,993,995',
        description: 'SMTP, POP3, IMAP',
      },
      {
        id: 'ports-db',
        label: 'Databases',
        ports: '3306,5432,6379,27017,1433,1521',
        description: 'MySQL, Postgres, Redis, MongoDB, etc.',
      },
      {
        id: 'ports-file',
        label: 'File Transfer',
        ports: '20,21,445,139',
        description: 'FTP and SMB',
      },
    ],
  },
  {
    category: 'Dev & IoT',
    items: [
      {
        id: 'ports-dev',
        label: 'Dev Servers',
        ports: '3000,4200,5173,8000,8080,9229',
        description: 'Local development ports',
      },
      {
        id: 'ports-iot',
        label: 'IoT / MQTT',
        ports: '1883,8883,5683,502',
        description: 'MQTT, CoAP, Modbus',
      },
      {
        id: 'ports-quick',
        label: 'Quick Scan',
        ports: '22,80,443',
        description: 'Fast 3-port sweep',
      },
    ],
  },
];

/** @type {Map<string, PortPreset>} */
export const PORT_PRESET_BY_ID = new Map(
  PORT_PRESETS.flatMap((g) => g.items).map((item) => [item.id, item])
);

/**
 * @typedef {Object} SubnetEnumPreset
 * @property {string} id
 * @property {string} label
 * @property {string} base
 * @property {number} octetIndex
 * @property {number} start
 * @property {number} end
 * @property {number} [prefix]
 * @property {string} [description]
 */

/** @type {Array<{ category: string, items: SubnetEnumPreset[] }>} */
export const SUBNET_ENUM_PRESETS = [
  {
    category: 'General — Home & Office',
    items: [
      {
        id: 'sub-gen-home-near',
        label: 'Home nearby',
        base: '192.168.1.0/24',
        octetIndex: 3,
        start: 0,
        end: 2,
        description: '192.168.0–2.0/24 — typical home router blocks',
      },
      {
        id: 'sub-gen-home-wide',
        label: 'Home extended',
        base: '192.168.1.0/24',
        octetIndex: 3,
        start: 0,
        end: 10,
        description: '192.168.0–10.0/24 — multi-AP / guest VLAN sweep',
      },
      {
        id: 'sub-gen-office',
        label: 'Office 10.x',
        base: '10.10.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 10,
        description: '10.10.0–10.0/24 — common corporate segmentation',
      },
      {
        id: 'sub-gen-dhcp',
        label: 'DHCP hosts',
        base: '192.168.1.0/24',
        octetIndex: 4,
        start: 2,
        end: 50,
        description: '192.168.1.2–50 — typical DHCP client range',
      },
      {
        id: 'sub-gen-gateways',
        label: 'Gateway .1 sweep',
        base: '192.168.1.1/32',
        octetIndex: 3,
        start: 0,
        end: 10,
        prefix: 32,
        description: '192.168.0–10.1 — router gateway addresses',
      },
    ],
  },
  {
    category: 'General — Private Ranges',
    items: [
      {
        id: 'sub-gen-10-local',
        label: '10.0.0–5',
        base: '10.0.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 5,
        description: '10.0.0–5.0/24 — Class A private slice',
      },
      {
        id: 'sub-gen-10-wide',
        label: '10.0.0–20',
        base: '10.0.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 20,
        description: '10.0.0–20.0/24 — wider datacenter sweep',
      },
      {
        id: 'sub-gen-172-private',
        label: '172.16–20',
        base: '172.16.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 4,
        description: '172.16–20.0.0/24 — Class B private blocks',
      },
      {
        id: 'sub-gen-192-lab',
        label: 'Lab /28 blocks',
        base: '192.168.1.0/28',
        octetIndex: 3,
        start: 0,
        end: 15,
        prefix: 28,
        description: '192.168.0–15.0/28 — small lab subnets (16 hosts each)',
      },
    ],
  },
  {
    category: 'Docker',
    items: [
      {
        id: 'sub-docker-default',
        label: 'Default bridge',
        base: '172.17.0.0/24',
        octetIndex: 4,
        start: 1,
        end: 20,
        description: '172.17.0.1–20 — default docker0 bridge containers',
      },
      {
        id: 'sub-docker-compose',
        label: 'Compose networks',
        base: '172.18.0.0/24',
        octetIndex: 3,
        start: 18,
        end: 22,
        description: '172.18–22.0.0/24 — docker-compose custom bridges',
      },
      {
        id: 'sub-docker-full',
        label: 'Docker range',
        base: '172.17.0.0/24',
        octetIndex: 2,
        start: 17,
        end: 20,
        description: '172.17–20.x.0/24 — full Docker private pool slice',
      },
    ],
  },
  {
    category: 'Kubernetes',
    items: [
      {
        id: 'sub-k8s-pods',
        label: 'Pod CIDR',
        base: '10.244.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 10,
        description: '10.244.0–10.0/24 — common Flannel/Calico pod ranges',
      },
      {
        id: 'sub-k8s-services',
        label: 'Service CIDR',
        base: '10.96.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 10,
        description: '10.96.0–10.0/24 — default Kubernetes service network',
      },
      {
        id: 'sub-k8s-nodes',
        label: 'Node network',
        base: '10.0.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 5,
        description: '10.0.0–5.0/24 — node / worker subnet',
      },
    ],
  },
  {
    category: 'Cloud & Hypervisor',
    items: [
      {
        id: 'sub-aws-vpc',
        label: 'AWS default VPC',
        base: '172.31.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 3,
        description: '172.31.0–3.0/24 — AWS default VPC subnets',
      },
      {
        id: 'sub-vmware-nat',
        label: 'VMware NAT',
        base: '192.168.56.0/24',
        octetIndex: 3,
        start: 56,
        end: 57,
        description: '192.168.56–57.0/24 — VMware host-only / NAT',
      },
      {
        id: 'sub-hyperv-wsl',
        label: 'Hyper-V / WSL',
        base: '172.28.0.0/24',
        octetIndex: 3,
        start: 28,
        end: 30,
        description: '172.28–30.0/24 — WSL2 / Hyper-V virtual switch',
      },
      {
        id: 'sub-libvirt',
        label: 'Libvirt default',
        base: '192.168.122.0/24',
        octetIndex: 4,
        start: 1,
        end: 30,
        description: '192.168.122.1–30 — libvirt default NAT network',
      },
    ],
  },
  {
    category: 'IoT & VLAN',
    items: [
      {
        id: 'sub-iot-vlan',
        label: 'IoT VLAN',
        base: '192.168.100.0/24',
        octetIndex: 3,
        start: 100,
        end: 105,
        description: '192.168.100–105.0/24 — common IoT / guest VLANs',
      },
      {
        id: 'sub-cameras',
        label: 'Camera subnet',
        base: '192.168.1.100',
        octetIndex: 4,
        start: 100,
        end: 150,
        description: '192.168.1.100–150 — typical IP camera range',
      },
      {
        id: 'sub-link-local',
        label: 'Link-local slice',
        base: '169.254.0.0/24',
        octetIndex: 3,
        start: 0,
        end: 5,
        description: '169.254.0–5.0/24 — APIPA / link-local (limited)',
      },
    ],
  },
];

/** @type {Map<string, SubnetEnumPreset>} */
export const SUBNET_ENUM_PRESET_BY_ID = new Map(
  SUBNET_ENUM_PRESETS.flatMap((g) => g.items).map((item) => [item.id, item])
);

/**
 * @typedef {Object} PathPreset
 * @property {string} id
 * @property {string} label
 * @property {string} paths
 * @property {string} [description]
 */

/** @type {Array<{ category: string, items: PathPreset[] }>} */
export const PATH_PRESETS = [
  {
    category: 'General',
    items: [
      {
        id: 'path-gen-essential',
        label: 'Essential',
        paths: '/,/robots.txt,/sitemap.xml,/favicon.ico,/humans.txt',
        description: 'Baseline web discovery paths',
      },
      {
        id: 'path-gen-wellknown',
        label: 'Well-Known',
        paths: '/.well-known/security.txt,/.well-known/change-password,/.well-known/apple-app-site-association,/.well-known/assetlinks.json',
        description: 'RFC 8615 well-known URIs',
      },
      {
        id: 'path-gen-admin',
        label: 'Admin & Auth',
        paths: '/admin,/login,/dashboard,/signin,/signup,/auth,/oauth,/sso,/console',
        description: 'Admin panels and authentication routes',
      },
      {
        id: 'path-gen-api',
        label: 'API & Docs',
        paths: '/api,/api/v1,/api/v2,/graphql,/swagger,/swagger-ui.html,/openapi.json,/docs',
        description: 'REST, GraphQL, and API documentation',
      },
      {
        id: 'path-gen-ops',
        label: 'Health & Ops',
        paths: '/health,/healthz,/ready,/live,/status,/metrics,/ping',
        description: 'Health checks and observability endpoints',
      },
      {
        id: 'path-gen-sensitive',
        label: 'Sensitive Files',
        paths: '/.env,/.env.local,/.env.production,/config,/.git/HEAD,/.git/config,/backup,/dump.sql',
        description: 'Exposed secrets, configs, and backups',
      },
    ],
  },
  {
    category: 'PHP',
    items: [
      {
        id: 'path-php-core',
        label: 'PHP Core',
        paths: '/index.php,/phpinfo.php,/info.php,/composer.json,/composer.lock,/vendor/autoload.php',
        description: 'PHP entry points and Composer artifacts',
      },
      {
        id: 'path-php-laravel',
        label: 'Laravel',
        paths: '/.env,/storage/logs/laravel.log,/artisan,/public/index.php,/horizon,/telescope',
        description: 'Laravel framework paths and debug tools',
      },
      {
        id: 'path-php-wordpress',
        label: 'WordPress',
        paths: '/wp-admin,/wp-login.php,/wp-json/wp/v2/users,/xmlrpc.php,/wp-content/debug.log,/readme.html',
        description: 'WordPress admin, API, and debug surfaces',
      },
      {
        id: 'path-php-drupal',
        label: 'Drupal',
        paths: '/user/login,/CHANGELOG.txt,/core/install.php,/admin,/sites/default/files',
        description: 'Drupal CMS paths',
      },
      {
        id: 'path-php-symfony',
        label: 'Symfony',
        paths: '/_profiler,/app_dev.php,/config/packages,/var/log/prod.log,/bundles',
        description: 'Symfony profiler and dev artifacts',
      },
    ],
  },
  {
    category: 'Next.js',
    items: [
      {
        id: 'path-next-core',
        label: 'Next.js Core',
        paths: '/_next/static,/api,/api/health,/404,/500',
        description: 'Next.js static assets and API routes',
      },
      {
        id: 'path-next-app-router',
        label: 'App Router',
        paths: '/api/auth,/api/trpc,/manifest.webmanifest,/opengraph-image,/sitemap.xml',
        description: 'App Router API and metadata routes',
      },
      {
        id: 'path-next-vercel',
        label: 'Vercel / Deploy',
        paths: '/_vercel/insights,/vercel.json,/.well-known/vercel/security,/api/revalidate',
        description: 'Vercel deployment and ISR endpoints',
      },
      {
        id: 'path-next-auth',
        label: 'NextAuth',
        paths: '/api/auth/signin,/api/auth/session,/api/auth/providers,/api/auth/callback',
        description: 'NextAuth.js authentication routes',
      },
    ],
  },
  {
    category: 'Node.js',
    items: [
      {
        id: 'path-node-express',
        label: 'Express',
        paths: '/api,/health,/status,/package.json,/node_modules,/graphql',
        description: 'Express.js common routes and leaks',
      },
      {
        id: 'path-node-nest',
        label: 'NestJS',
        paths: '/api,/api/docs,/api-json,/health,/metrics',
        description: 'NestJS API and Swagger docs',
      },
      {
        id: 'path-node-socket',
        label: 'Socket.io / WS',
        paths: '/socket.io/,/socket.io/socket.io.js,/ws,/websocket',
        description: 'WebSocket and Socket.io endpoints',
      },
      {
        id: 'path-node-pm2',
        label: 'PM2 / Process',
        paths: '/pm2,/process.json,/ecosystem.config.js,/server.js,/app.js',
        description: 'Node process manager artifacts',
      },
    ],
  },
  {
    category: 'React & Vite',
    items: [
      {
        id: 'path-react-cra',
        label: 'Create React App',
        paths: '/static/js/main.js,/static/css/main.css,/asset-manifest.json,/service-worker.js',
        description: 'CRA build output paths',
      },
      {
        id: 'path-vite',
        label: 'Vite',
        paths: '/@vite/client,/src/main.tsx,/assets/index.js,/vite.config.js',
        description: 'Vite dev server and source exposure',
      },
      {
        id: 'path-react-router',
        label: 'SPA Routes',
        paths: '/dashboard,/settings,/profile,/app,/home',
        description: 'Common client-side routed pages',
      },
    ],
  },
  {
    category: 'Python',
    items: [
      {
        id: 'path-django',
        label: 'Django',
        paths: '/admin/,/__debug__/,/static/admin/,/media/,/api/,/robots.txt',
        description: 'Django admin, debug toolbar, and static',
      },
      {
        id: 'path-flask',
        label: 'Flask / FastAPI',
        paths: '/docs,/redoc,/openapi.json,/api/docs,/health,/static',
        description: 'Flask and FastAPI documentation routes',
      },
    ],
  },
  {
    category: 'Java & .NET',
    items: [
      {
        id: 'path-spring',
        label: 'Spring Boot',
        paths: '/actuator,/actuator/health,/actuator/env,/swagger-ui.html,/v3/api-docs,/h2-console',
        description: 'Spring Actuator and API docs',
      },
      {
        id: 'path-aspnet',
        label: 'ASP.NET',
        paths: '/swagger,/health,/api,/hangfire,/elmah.axd,/_framework/blazor.webassembly.js',
        description: 'ASP.NET Core and Blazor paths',
      },
    ],
  },
  {
    category: 'Ruby & Go',
    items: [
      {
        id: 'path-rails',
        label: 'Ruby on Rails',
        paths: '/rails/info,/assets,/api,/sidekiq,/letter_opener',
        description: 'Rails info, assets, and job dashboards',
      },
      {
        id: 'path-go',
        label: 'Go Services',
        paths: '/health,/healthz,/ready,/metrics,/debug/pprof,/debug/vars',
        description: 'Go microservice standard endpoints',
      },
    ],
  },
  {
    category: 'Web Servers',
    items: [
      {
        id: 'path-nginx',
        label: 'Nginx',
        paths: '/nginx_status,/stub_status,/server-status',
        description: 'Nginx status and monitoring pages',
      },
      {
        id: 'path-apache',
        label: 'Apache',
        paths: '/server-status,/server-info,/.htaccess,/.htpasswd',
        description: 'Apache mod_status and config leaks',
      },
      {
        id: 'path-cms-other',
        label: 'Other CMS',
        paths: '/joomla/administrator,/administrator,/typo3,/ghost/api,/strapi/admin',
        description: 'Joomla, TYPO3, Ghost, Strapi paths',
      },
    ],
  },
];

/** @type {Map<string, PathPreset>} */
export const PATH_PRESET_BY_ID = new Map(
  PATH_PRESETS.flatMap((g) => g.items).map((item) => [item.id, item])
);
