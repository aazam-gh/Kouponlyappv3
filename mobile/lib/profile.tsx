import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  fetchPreferences,
  fetchProfile,
  removeStorageAsset,
  signedUrl,
  updatePreferences,
  updateProfile,
  uploadStorageAsset,
} from "@/lib/backend";
import { useAuth } from "@/lib/auth";
import { pickAvatar } from "@/lib/media";

type Profile = {
  full_name: string;
  first_name?: string;
  last_name?: string;
  email: string;
  city: string;
  mobile: string;
  avatar_path: string | null;
  date_of_birth: string | null;
  first_name_edit_used: boolean;
  last_name_edit_used: boolean;
  date_of_birth_edit_used: boolean;
  mobile_edit_used: boolean;
  avatar_edit_used: boolean;
};
type Preferences = {
  offer_alerts: boolean;
  location: string;
  language: string;
};
type Value = {
  profile: Profile;
  profileLoading: boolean;
  profileError: boolean;
  preferences: Preferences;
  avatarUrl: string | null;
  uploading: boolean;
  progress: number;
  refresh: () => Promise<void>;
  saveProfile: (value: Profile) => Promise<void>;
  savePreferences: (value: Preferences) => Promise<void>;
  chooseAvatar: () => Promise<void>;
};
const emptyProfile: Profile = {
  full_name: "",
  email: "",
  city: "",
  mobile: "",
  avatar_path: null,
  date_of_birth: null,
  first_name_edit_used: false,
  last_name_edit_used: false,
  date_of_birth_edit_used: false,
  mobile_edit_used: false,
  avatar_edit_used: false,
};
const defaults: Preferences = {
  offer_alerts: true,
  location: "",
  language: "English",
};
const rejectedByServer = (error: unknown) => /^(?:P0001|42501|22|23)/.test(String((error as {code?:string})?.code ?? ''));
const Context = createContext<Value>({
  profile: emptyProfile,
  profileLoading: false,
  profileError: false,
  preferences: defaults,
  avatarUrl: null,
  uploading: false,
  progress: 0,
  refresh: async () => {},
  saveProfile: async () => {},
  savePreferences: async () => {},
  chooseAvatar: async () => {},
});
export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [loadedOwner, setLoadedOwner] = useState<string>();
  const [failedOwner, setFailedOwner] = useState<string>();
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [preferences, setPreferences] = useState(defaults);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const owner = useRef(user?.id);
  owner.current = user?.id;
  const request = useRef(0);
  const uploadTask = useRef<ReturnType<typeof uploadStorageAsset> | null>(null);
  const pendingKey = (kind: "profile" | "preferences") =>
    `kouponly.user.${user?.id}.${kind}.pending.v1`;
  const refresh = useCallback(async () => {
    const current = ++request.current;
    const isCurrent = () => current === request.current && owner.current === user?.id;
    if (!user) {
      setProfile(emptyProfile);
      setPreferences(defaults);
      setAvatarUrl(null);
      return;
    }
    setFailedOwner(undefined);
    const [storedProfile, storedPreferences] = await Promise.all([
      AsyncStorage.getItem(`kouponly.user.${user.id}.profile.pending.v1`),
      AsyncStorage.getItem(`kouponly.user.${user.id}.preferences.pending.v1`),
    ]).catch(() => [null, null]);
    if (!isCurrent()) return;
    let pendingProfile = storedProfile;
    const preferenceTask = (async () => {
      let pending = storedPreferences;
      const key = `kouponly.user.${user.id}.preferences.pending.v1`;
      if (pending) {
        try {
          await updatePreferences(JSON.parse(pending));
          await AsyncStorage.removeItem(key);
          pending = null;
        } catch {}
      }
      if (!isCurrent()) return;
      if (pending) {
        try { setPreferences({ ...defaults, ...JSON.parse(pending) }); } catch {}
      } else {
        const pref = await fetchPreferences(user.id).catch(() => null);
        if (pref && isCurrent()) setPreferences(pref);
      }
    })();
    if (pendingProfile)
      try {
        await updateProfile(JSON.parse(pendingProfile));
        await AsyncStorage.removeItem(
          `kouponly.user.${user.id}.profile.pending.v1`,
        );
        pendingProfile = null;
      } catch (error) {
        if (rejectedByServer(error)) {
          await AsyncStorage.removeItem(`kouponly.user.${user.id}.profile.pending.v1`).catch(() => {});
          pendingProfile = null;
        }
      }
    if (!isCurrent()) return;
    let row: Awaited<ReturnType<typeof fetchProfile>>;
    try {
      row = await fetchProfile(user.id);
    } catch (error) {
      if (isCurrent()) setFailedOwner(user.id);
      throw error;
    }
    if (!isCurrent()) return;
    const next = {
      full_name:
        row?.full_name ||
        (user.user_metadata.full_name as string | undefined) ||
        "",
      first_name: row?.first_name,
      last_name: row?.last_name,
      email: user.email ?? row?.email ?? "",
      city: row?.city ?? "",
      mobile: row?.mobile ?? "",
      avatar_path: row?.avatar_path ?? null,
      date_of_birth: row?.date_of_birth ?? null,
      first_name_edit_used: row?.first_name_edit_used ?? false,
      last_name_edit_used: row?.last_name_edit_used ?? false,
      date_of_birth_edit_used: row?.date_of_birth_edit_used ?? false,
      mobile_edit_used: row?.mobile_edit_used ?? false,
      avatar_edit_used: row?.avatar_edit_used ?? false,
    };
    // A damaged local draft must not prevent the server profile from loading.
    let draft: Partial<Profile> = {};
    try { if (pendingProfile) draft = JSON.parse(pendingProfile); } catch {}
    setProfile({ ...next, ...draft });
    setLoadedOwner(user.id);
    const avatarTask = next.avatar_path ? signedUrl("avatars", next.avatar_path).catch(() => null) : Promise.resolve(null);
    await Promise.all([
      preferenceTask,
      avatarTask.then(avatar => {
        if (isCurrent()) setAvatarUrl(avatar);
      }),
    ]);
  }, [user?.id]);
  useEffect(() => {
    setLoadedOwner(undefined);setFailedOwner(undefined);setProfile(emptyProfile);setPreferences(defaults);setAvatarUrl(null);
    setUploading(false);setProgress(0);
    void refresh().catch(() => {});
    return () => { ++request.current;uploadTask.current?.cancel();uploadTask.current=null; };
  }, [refresh, user?.id]);
  const saveProfile = useCallback(
    async (value: Profile) => {
      setProfile(value);
      if (user)
        try {
          await updateProfile(value);
          await AsyncStorage.removeItem(pendingKey("profile"));
        } catch (error) {
          if(rejectedByServer(error)){if(owner.current===user.id)setProfile(profile);throw error;}
          await AsyncStorage.setItem(
            pendingKey("profile"),
            JSON.stringify(value),
          );
          throw error;
        }
    },
    [user?.id, profile],
  );
  const savePreferences = useCallback(
    async (value: Preferences) => {
      setPreferences(value);
      if (user)
        try {
          await updatePreferences(value);
          await AsyncStorage.removeItem(pendingKey("preferences"));
        } catch (error) {
          await AsyncStorage.setItem(
            pendingKey("preferences"),
            JSON.stringify(value),
          );
          throw error;
        }
    },
    [user?.id],
  );
  const chooseAvatar = useCallback(async () => {
    if (!user) throw new Error("Sign in to upload a profile photo.");
    const asset = await pickAvatar(user.id);
    if (!asset || owner.current !== user.id) return;
    setUploading(true);
    setProgress(0);
    const previous = profile.avatar_path;
    try {
      const upload = uploadStorageAsset(asset, user.id, value => { if(owner.current===user.id)setProgress(value); });
      uploadTask.current=upload;
      await upload.promise;
      if(owner.current!==user.id)return;
      setProfile((value) => ({ ...value, avatar_path: asset.path, avatar_edit_used: true }));
      const avatar=await signedUrl("avatars", asset.path).catch(()=>null);
      if(owner.current!==user.id)return;
      setAvatarUrl(avatar);
      if (previous && previous !== asset.path)
        void removeStorageAsset({ bucket: "avatars", path: previous }).catch(
          () => {},
        );
    } finally {
      if(owner.current===user.id){uploadTask.current=null;setUploading(false);}
    }
  }, [user?.id, profile.avatar_path]);
  const value = useMemo(
    () => ({
      profile: user && loadedOwner === user.id ? profile : emptyProfile,
      profileLoading: !!user && loadedOwner !== user.id && failedOwner !== user.id,
      profileError: !!user && loadedOwner !== user.id && failedOwner === user.id,
      preferences: user && loadedOwner === user.id ? preferences : defaults,
      avatarUrl: user && loadedOwner === user.id ? avatarUrl : null,
      uploading,
      progress,
      refresh,
      saveProfile,
      savePreferences,
      chooseAvatar,
    }),
    [
      user?.id, loadedOwner, failedOwner, profile,
      preferences,
      avatarUrl,
      uploading,
      progress,
      refresh,
      saveProfile,
      savePreferences,
      chooseAvatar,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useProfile = () => useContext(Context);
