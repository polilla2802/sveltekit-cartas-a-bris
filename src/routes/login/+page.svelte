<script lang="ts">
  import { goto } from "$app/navigation";
  import { getAdditionalUserInfo } from "firebase/auth";
  import Icon from "@iconify/svelte";
  import { logInUserWithMail, signInWithGoogle } from "#lib/firebase/auth.ts";
  import { ensureAppUser } from "#lib/firebase/registration.ts";
  import { authState } from "#lib/firebase/session.ts";
  import Welcome from "#lib/components/messages/Welcome.svelte";

  const title: string = "Login";

  let email = $state("");
  let password = $state("");
  let error: string | undefined = $state();
  let logging = $state(false);

  const loginUserWithMail = async () => {
    logging = true;
    error = undefined;

    try {
      await logInUserWithMail(email, password);
      await goto("/");
    } catch (e) {
      logging = false;
      error = (e as Error).message;
    }
  };

  const loginUserWithGoogle = async () => {
    logging = true;
    error = undefined;

    try {
      const userCredential = await signInWithGoogle();
      const isNewUser =
        getAdditionalUserInfo(userCredential)?.isNewUser ?? false;
      // Registra el perfil en la BD si aún no existe (usuario nuevo o registro anterior fallido).
      await ensureAppUser(userCredential.user, isNewUser);
      await goto("/");
    } catch (e) {
      logging = false;
      error = (e as Error).message;
    }
  };
</script>

{#if $authState.user != null && !logging}
  <p>Ya tienes una sesión activa</p>
{:else}
  <Welcome {title}></Welcome>

  {#if logging}
    <p>Iniciando Sesión...</p>
  {:else}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        loginUserWithMail();
      }}
    >
      <label>
        Email:
        <input type="email" bind:value={email} required />
      </label>
      <label>
        Password:
        <input type="password" bind:value={password} required />
      </label>
      <button class="form-btn" type="submit">Login con Email</button>
    </form>
    <form
      onsubmit={(event) => {
        event.preventDefault();
        loginUserWithGoogle();
      }}
    >
      <button class="form-btn google-btn flex gap-2" type="submit"
        >Login con Google <div class="icon-container">
          <Icon icon="flat-color-icons:google" width="25" height="25" />
        </div></button
      >
    </form>
    {#if error}
      <p class="text-center text-red-500">{error}</p>
    {/if}
  {/if}
{/if}
