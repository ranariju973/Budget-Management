import AsyncStorage from "@react-native-async-storage/async-storage";
import Loader from "../components/Loader";
import SharedDesign from "../components/SharedDesign";
import React, { useState, useEffect, useRef } from "react";
import { router, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import {
  Screen,
  Card,
  Field,
  Button,
  Label,
  ErrorMessage,
} from "../components/ui";
import { API_URL, request, useApp } from "../lib/state";
export default function Auth() {
  const { signIn, session, ready } = useApp();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [signup, setSignup] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const used = useRef("");
  useEffect(() => {
    if (ready && session && !code) router.replace("/");
  }, [ready, session, code]);
  useEffect(() => {
    if (!code || used.current === code) return;
    used.current = code;
    setBusy(true);
    (async () => {
      const verifier = await SecureStore.getItemAsync("oauth_verifier");
      if (!verifier)
        throw new Error("Start Google sign-in again on this phone.");
      const data = await request("/auth/mobile/exchange", undefined, "POST", {
        code,
        verifier,
      });
      await SecureStore.deleteItemAsync("oauth_verifier");
      await AsyncStorage.setItem('authNotice', JSON.stringify({id:Crypto.randomUUID(),kind:'success',title:'Signed in successfully'}));
      await signIn(data.token);
      const invite = await AsyncStorage.getItem("pendingInvite");
      await AsyncStorage.removeItem("pendingInvite");
      if (invite) router.replace({ pathname: "/join/[token]", params: { token: invite } });
      else router.replace("/");
    })()
      .catch(async (e) => { await AsyncStorage.setItem('authNotice',JSON.stringify({id:Crypto.randomUUID(),kind:'error',title:e.message}));router.replace('/auth'); })
      .finally(() => setBusy(false));
  }, [code, signIn]);
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const data = await request(
        signup ? "/auth/signup" : "/auth/login",
        undefined,
        "POST",
        { name, email, password },
      );
      await AsyncStorage.setItem('authNotice', JSON.stringify({id:Crypto.randomUUID(),kind:'success',title:'Signed in successfully'}));
      await signIn(data.token);
      router.replace("/");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const google = async () => {
    try {
      setError("");
      const verifier =
        Crypto.randomUUID().replaceAll("-", "") +
        Crypto.randomUUID().replaceAll("-", "");
      await SecureStore.setItemAsync("oauth_verifier", verifier);
      const hash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        verifier,
        { encoding: Crypto.CryptoEncoding.BASE64 },
      );
      const challenge = hash
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, "");
      await WebBrowser.openBrowserAsync(
        `${API_URL}/auth/google/mobile?challenge=${challenge}`,
      );
    } catch (e: any) {
      setError(e.message);
    }
  };
  if (!code) return <SharedDesign initialPath="/login" />;
  return (
    <Screen
      artwork title="Modern tools for modern budgets"
      subtitle="Track everyday spending. Keep borrowed and lent money clear."
    >
      <Card>
        <Label large>{signup ? "Create account" : "Welcome back"}</Label>
        {signup && <Field label="Name" value={name} onChangeText={setName} />}
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        {busy && <Loader variant="dots" label="Signing in" />}
        <ErrorMessage message={error} />
        <Button
          title={busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
          disabled={busy}
          onPress={submit}
        />
        <Button
          secondary
          title="Continue with Google"
          disabled={busy}
          onPress={google}
        />
        <Button
          secondary
          title={signup ? "Already have an account" : "Create an account"}
          onPress={() => setSignup(!signup)}
        />
      </Card>
    </Screen>
  );
}
