# ThreadShelf server search integration

The optional Suite patch adds cursor-paged search to upstream ThreadShelf **1.5.0**, **1.4.1** and **1.3.0**. Apply it on the machine that builds or runs your server. Reader detects the capability on its next search.

Download the Suite source and use the exact upstream checkout for your server version. From the Suite source root, check the target and preview the changes. Replace `../ThreadShelf` with the path to your upstream checkout.

```sh
node server-patch/manage.mjs check ../ThreadShelf
node server-patch/manage.mjs install ../ThreadShelf --dry-run
```

Stop the server before running `node server-patch/manage.mjs install ../ThreadShelf`. Keep the backup inside the upstream checkout for rollback. Follow the version-specific dependency, build, restart and verification instructions in the [Suite server patch guide](https://github.com/Davoda1/ThreadShelf-Local-Suite/tree/master/server-patch). Tagged upstream source is available from the [ThreadShelf project](https://github.com/ChrystianSchutz/ThreadShelf/tags).
