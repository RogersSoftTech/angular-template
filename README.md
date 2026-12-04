# Angular starter

## Initialize a new project

Use Node.js `^22.22.3`, `^24.15.0`, or `>=26.0.0` and npm. From a fresh
copy of the template, run:

```sh
npm run initialize -- MyProject
```

Omit `-- MyProject` to use the repository directory name. Names may contain
ASCII letters, digits, spaces, underscores, and hyphens, and must start with
a letter. Quote names containing spaces. The initializer converts words and
camel case to a lowercase hyphenated project name (for example, `MyProject`
becomes `my-project`).
The resulting name must be at most 214 characters and cannot be the original
template name.

The script checks its required files and template placeholders before writing;
it refuses to run on an already-initialized or inconsistent template. It updates
the package and lockfile names, Angular project and targets, application title,
test expectation, and README heading. It does not rename the generic `app`
directories or change Git configuration or history. It writes an
`.angular-template-initialized` marker after completing initialization.

## GitHub template automation

In repositories created from this template, the initialization workflow uses
the repository name and commits the result to the default branch after testing
and building it. It runs on default-branch creation or pushes, with an hourly
fallback, and can also be started manually from the Actions tab. Automatic
initialization requires a single-commit repository; manual dispatch can
initialize a checked template with additional commits. The original template
repository is excluded.

Reruns use the initialization marker to leave an initialized project alone,
even after its application files change. Missing or invalid placeholders or
an invalid marker cause a failure without a commit. Keep the marker in the
repository. The workflow needs Actions write access to repository contents and
permission to push to the default branch. Branch protection or disabled Actions
may require manual initialization instead.

## CI and Azure Static Web Apps

Angular CI runs on pushes and pull requests: it installs the locked
dependencies, runs Angular tests, and builds the application. On an
uninitialized template it also runs the initializer smoke tests.

Deployment is opt-in and runs only when manually started from the default
branch. To enable it in an initialized project:

1. Create an Azure Static Web App with deployment-token authorization. If
   prompted for a deployment source, choose **Other** to avoid generating a
   second workflow.
2. Obtain its deployment token in the Azure portal and add it as the GitHub
   Actions repository secret `AZURE_STATIC_WEB_APPS_API_TOKEN` under
   **Settings > Secrets and variables > Actions**.
3. Ensure Actions are enabled and the initialization marker is committed to
   the default branch. In **Actions**, select **Deploy Azure Static Web App**,
   choose the default branch, and select **Run workflow**.

The workflow tests and builds the app, then uploads `dist/app/browser`; it
does not deploy an API or create preview environments. The included
`public/staticwebapp.config.json` enables client-side Angular route fallback.
To redeploy, run the workflow again. For token rotation and retrieval, see
[Azure deployment token management](https://learn.microsoft.com/en-us/azure/static-web-apps/deployment-token-management).

## Develop and verify

In a fresh template copy, run `npm run test:initialize` to exercise the
initializer without installing dependencies. Install dependencies with
`npm ci`, then run `npm start` for local development. Run
`npm test -- --watch=false` for Angular tests and
`npm run build` for a production build. The browser build is written to
`dist/app/browser`.

PrimeNG uses the `PRIMENG_LICENSE` environment variable during production
builds. Set it locally when needed; the development server runs without a
license by default. CI and deployment use the default empty value. A project
that needs a license can customize its build workflow; values compiled into
browser assets are visible to users and must not be treated as secrets.
