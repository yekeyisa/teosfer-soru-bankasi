"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  App,
} from "@capacitor/app";

import {
  Capacitor,
} from "@capacitor/core";

import {
  usePathname,
  useRouter,
} from "next/navigation";


const EXIT_CONFIRMATION_WINDOW_MS =
  2_000;


/**
 * Uygulamanın navigasyon açısından "root" kabul edilen sayfaları.
 *
 * Bu sayfalarda geriye gidilecek güvenli bir TEOSFER route'u yoksa:
 *
 * 1. ilk geri basışı kullanıcıyı uyarır,
 * 2. ikinci geri basışı uygulamayı kapatır.
 */
const ROOT_PATHS =
  new Set<string>([
    "/",
    "/panel",
    "/sign-in",
  ]);


/**
 * Custom modal/sheet'lerin merkezi Android back controller'a
 * bağlanabilmesi için handler registry.
 *
 * Büyük priority daha önce çalışır.
 * Aynı priority'de en son register edilen handler önce çalışır.
 */
type RegisteredBackHandler = {
  id: symbol;
  priority: number;
  sequence: number;
  handler:
    () =>
      | void
      | boolean
      | Promise<void | boolean>;
};


const registeredBackHandlers =
  new Map<
    symbol,
    RegisteredBackHandler
  >();


let backHandlerSequence =
  0;


/**
 * Custom modal/sheet/component'lerin kullanabileceği kayıt fonksiyonu.
 *
 * Örnek:
 *
 * const unregister = registerAndroidBackHandler({
 *   priority: 200,
 *   handler: () => {
 *     setOpen(false);
 *     return true;
 *   },
 * });
 */
export function registerAndroidBackHandler(
  input: {
    priority?: number;

    handler:
      () =>
        | void
        | boolean
        | Promise<void | boolean>;
  }
) {
  const id =
    Symbol(
      "teosfer-android-back-handler"
    );

  backHandlerSequence += 1;

  registeredBackHandlers.set(
    id,
    {
      id,

      priority:
        input.priority ??
        100,

      sequence:
        backHandlerSequence,

      handler:
        input.handler,
    }
  );

  return () => {
    registeredBackHandlers.delete(
      id
    );
  };
}


/**
 * En yüksek öncelikli custom UI handler'ını çalıştırır.
 *
 * Modal / sheet / drawer gibi bileşenler burada route navigation'dan
 * daha yüksek öncelik alır.
 */
async function runRegisteredBackHandler() {
  const handlers =
    Array.from(
      registeredBackHandlers.values()
    ).sort(
      (
        left,
        right
      ) => {
        if (
          left.priority !==
          right.priority
        ) {
          return (
            right.priority -
            left.priority
          );
        }

        return (
          right.sequence -
          left.sequence
        );
      }
    );

  const candidate =
    handlers[0];

  if (
    !candidate
  ) {
    return false;
  }

  const result =
    await candidate.handler();

  /*
   * Handler explicit false döndürmedikçe eventi consume edilmiş kabul ediyoruz.
   *
   * Bu sayede:
   *
   * () => setOpen(false)
   *
   * gibi basit handler'lar da çalışır.
   */
  return result !== false;
}


/**
 * Radix/shadcn Dialog veya Sheet gibi Escape ile kapanan mevcut overlay'ler
 * için compatibility fallback.
 *
 * Custom bileşenlerde registerAndroidBackHandler tercih edilmelidir.
 */
function tryDismissOpenOverlay() {
  if (
    typeof document ===
    "undefined"
  ) {
    return false;
  }

  const openDialogs =
    Array.from(
      document.querySelectorAll<HTMLElement>(
        [
          '[role="dialog"][data-state="open"]',
          '[role="alertdialog"][data-state="open"]',
          '[data-teosfer-modal="true"][data-state="open"]',
          '[data-teosfer-sheet="true"][data-state="open"]',
        ].join(",")
      )
    );

  if (
    openDialogs.length ===
    0
  ) {
    return false;
  }

  /*
   * Portal DOM'da en son bulunan açık overlay top-most kabul edilir.
   */
  const topOverlay =
    openDialogs[
      openDialogs.length -
      1
    ];

  /*
   * Radix Dialog/Sheet Escape ile kapanır.
   * Önce focus edilen elemana, sonra document'a event gönderilir.
   */
  const keyboardEvent =
    new KeyboardEvent(
      "keydown",
      {
        key:
          "Escape",

        code:
          "Escape",

        bubbles:
          true,

        cancelable:
          true,
      }
    );

  const activeElement =
    document.activeElement;

  if (
    activeElement instanceof
    HTMLElement &&
    topOverlay.contains(
      activeElement
    )
  ) {
    activeElement.dispatchEvent(
      keyboardEvent
    );
  } else {
    document.dispatchEvent(
      keyboardEvent
    );
  }

  /*
   * Açık overlay bulunduysa route navigation'a devam etmiyoruz.
   *
   * Eğer overlay Escape'i bilinçli olarak preventDefault ediyorsa
   * Android back de o kritik dialogu kapatmaz.
   */
  return true;
}


function isRootPath(
  pathname: string
) {
  if (
    ROOT_PATHS.has(
      pathname
    )
  ) {
    return true;
  }

  return false;
}


export default function AndroidBackButtonController() {
  const router =
    useRouter();

  const pathname =
    usePathname();


  const pathnameRef =
    useRef(
      pathname
    );


  const lastExitPressAtRef =
    useRef(
      0
    );


  const exitHintTimerRef =
    useRef<
      ReturnType<
        typeof setTimeout
      > |
      null
    >(
      null
    );


  const [
    showExitHint,
    setShowExitHint,
  ] =
    useState(
      false
    );


  const [exitHintPathname, setExitHintPathname] = useState(pathname);
  if (exitHintPathname !== pathname) {
    setExitHintPathname(pathname);
    setShowExitHint(false);
  }

  useEffect(
    () => {
      pathnameRef.current =
        pathname;

      /*
       * Kullanıcı route değiştirdiyse eski "ikinci geri basışı" penceresi
       * geçersizdir.
       */
      lastExitPressAtRef.current =
        0;

      if (
        exitHintTimerRef.current
      ) {
        clearTimeout(
          exitHintTimerRef.current
        );

        exitHintTimerRef.current =
          null;
      }
    },
    [
      pathname,
    ]
  );


  useEffect(
    () => {
      if (
        !Capacitor.isNativePlatform() ||
        Capacitor.getPlatform() !==
          "android"
      ) {
        return;
      }


      let disposed =
        false;


      let listenerHandle:
        | {
            remove:
              () =>
                Promise<void>;
          }
        | null =
        null;


      const installListener =
        async () => {
          const handle =
            await App.addListener(
              "backButton",

              async (
                event
              ) => {
                /*
                 * ------------------------------------------------------------
                 * PRIORITY 1
                 * Explicit component/modal/sheet handler registry.
                 * ------------------------------------------------------------
                 */

                const handledByRegisteredUi =
                  await runRegisteredBackHandler();

                if (
                  handledByRegisteredUi
                ) {
                  lastExitPressAtRef.current =
                    0;

                  setShowExitHint(
                    false
                  );

                  return;
                }


                /*
                 * ------------------------------------------------------------
                 * PRIORITY 2
                 * Existing Radix/shadcn/custom dialog/sheet compatibility.
                 * ------------------------------------------------------------
                 */

                if (
                  tryDismissOpenOverlay()
                ) {
                  lastExitPressAtRef.current =
                    0;

                  setShowExitHint(
                    false
                  );

                  return;
                }


                const currentPathname =
                  pathnameRef.current ||
                  "/";


                /*
                 * ------------------------------------------------------------
                 * PRIORITY 3
                 * Next.js / WebView history.
                 *
                 * Capacitor's event.canGoBack is derived from WebView history.
                 * ------------------------------------------------------------
                 */

                if (
                  !isRootPath(
                    currentPathname
                  ) &&
                  event.canGoBack
                ) {
                  lastExitPressAtRef.current =
                    0;

                  setShowExitHint(
                    false
                  );

                  router.back();

                  return;
                }


                /*
                 * Non-root bir route'tayız fakat WebView history yok.
                 *
                 * Kullanıcıyı uygulamanın canonical home route'una taşıyoruz;
                 * doğrudan app exit yapmıyoruz.
                 */
                if (
                  !isRootPath(
                    currentPathname
                  )
                ) {
                  lastExitPressAtRef.current =
                    0;

                  setShowExitHint(
                    false
                  );

                  router.replace(
                    "/panel"
                  );

                  return;
                }


                /*
                 * ------------------------------------------------------------
                 * PRIORITY 4
                 * Root page — double-back-to-exit.
                 * ------------------------------------------------------------
                 */

                const now =
                  Date.now();

                const previousPress =
                  lastExitPressAtRef.current;


                if (
                  previousPress > 0 &&
                  now -
                    previousPress <=
                    EXIT_CONFIRMATION_WINDOW_MS
                ) {
                  lastExitPressAtRef.current =
                    0;

                  setShowExitHint(
                    false
                  );


                  if (
                    exitHintTimerRef.current
                  ) {
                    clearTimeout(
                      exitHintTimerRef.current
                    );

                    exitHintTimerRef.current =
                      null;
                  }


                  await App.exitApp();

                  return;
                }


                lastExitPressAtRef.current =
                  now;

                setShowExitHint(
                  true
                );


                if (
                  exitHintTimerRef.current
                ) {
                  clearTimeout(
                    exitHintTimerRef.current
                  );
                }


                exitHintTimerRef.current =
                  setTimeout(
                    () => {
                      lastExitPressAtRef.current =
                        0;

                      setShowExitHint(
                        false
                      );

                      exitHintTimerRef.current =
                        null;
                    },
                    EXIT_CONFIRMATION_WINDOW_MS
                  );
              }
            );


          if (
            disposed
          ) {
            await handle.remove();

            return;
          }


          listenerHandle =
            handle;
        };


      void installListener();


      return () => {
        disposed =
          true;


        if (
          exitHintTimerRef.current
        ) {
          clearTimeout(
            exitHintTimerRef.current
          );

          exitHintTimerRef.current =
            null;
        }


        if (
          listenerHandle
        ) {
          void listenerHandle.remove();
        }
      };
    },
    [
      router,
    ]
  );


  if (
    !showExitHint
  ) {
    return null;
  }


  return (
    <div
      aria-live="polite"
      role="status"
      className="
        pointer-events-none
        fixed
        bottom-[calc(5.75rem+env(safe-area-inset-bottom))]
        left-1/2
        z-[9999]
        -translate-x-1/2
        rounded-full
        bg-slate-950/90
        px-4
        py-2.5
        text-center
        text-sm
        font-semibold
        text-white
        shadow-xl
        backdrop-blur
      "
    >
      Çıkmak için tekrar geri tuşuna basın
    </div>
  );
}