<script lang="ts">
  import { goto } from "$app/navigation";
  import { getAdditionalUserInfo } from "firebase/auth";
  import Icon from "@iconify/svelte";
  import { signInWithGoogle, signUpWithMail } from "#lib/firebase/auth.ts";
  import {
    ensureAppUser,
    registerAppUser,
  } from "#lib/firebase/registration.ts";
  import { authState } from "#lib/firebase/session.ts";
  import Welcome from "#lib/components/messages/Welcome.svelte";

  const title: string = "Registrate";

  let userName: string = $state("");
  let name: string = $state("");
  let phoneNumber: string = $state("");
  let email: string = $state("");
  let password: string = $state("");
  let gender: string = $state("");
  let age: number | null = $state(null);
  let error: string | undefined = $state();
  let registering = $state(false);

  const registerUserWithMail = async () => {
    registering = true;
    error = undefined;

    try {
      await signUpWithMail(email, password);
      // Si el perfil no se puede guardar en la BD, se borra la cuenta de Firebase recién creada.
      await registerAppUser({ userName, name, phoneNumber, gender, age });
      await goto("/");
    } catch (e) {
      registering = false;
      error = (e as Error).message;
    }
  };

  const registerUserWithGoogle = async () => {
    registering = true;
    error = undefined;

    try {
      const userCredential = await signInWithGoogle();
      const isNewUser =
        getAdditionalUserInfo(userCredential)?.isNewUser ?? false;
      await ensureAppUser(userCredential.user, isNewUser);
      await goto("/");
    } catch (e) {
      registering = false;
      error = (e as Error).message;
    }
  };
</script>

<Welcome {title}></Welcome>

{#if registering}
  <p>Registrando...</p>
{:else}
  <form
    onsubmit={(event) => {
      event.preventDefault();
      registerUserWithMail();
    }}
  >
    <label>
      Usuario: <span class="text-red-500">*</span>
      <input type="text" bind:value={userName} required />
    </label>
    <label>
      Nombre Completo: <span class="text-red-500">*</span>
      <input type="text" bind:value={name} required />
    </label>
    <label>
      Email: <span class="text-red-500">*</span>
      <input type="email" bind:value={email} required />
    </label>
    <label>
      Password: <span class="text-red-500">*</span>
      <input type="password" bind:value={password} required />
    </label>
    <label>
      Teléfono:
      <input type="tel" bind:value={phoneNumber} />
    </label>
    <label>
      Edad:
      <input type="number" bind:value={age} max="120" min="0" />
    </label>
    <label>
      Sexo:
      <select bind:value={gender}>
        <option value="" disabled selected>Seleccionar</option>
        <option value="M">M</option>
        <option value="F">F</option>
        <option value="O">Otro</option>
      </select>
    </label>
    <button class="form-btn" type="submit">Registrate con Email</button>
  </form>
  {#if !$authState.user}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        registerUserWithGoogle();
      }}
    >
      <button class="form-btn google-btn flex gap-2" type="submit"
        >Registrate con Google <div class="icon-container">
          <Icon icon="flat-color-icons:google" width="25" height="25" />
        </div></button
      >
    </form>
  {/if}

  {#if error}
    <p class="text-center text-red-500">{error}</p>
  {/if}
{/if}
