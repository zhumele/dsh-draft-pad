/**
 * Host half of the Draft pad bundle.
 *
 * Everything the user sees lives in the browser half (`./client`), which the
 * client-modules system loads from the package's `./client` export. This row
 * exists so the package is an ordinary bundle the Loader can compose, enable
 * and remove; it registers nothing on the Host and holds no state.
 */
export function apply() {}
