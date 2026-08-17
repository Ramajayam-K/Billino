"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  BillnivoUser,
  ShopProfile,
  UserFormValues,
} from "@/types";
import {
  initialShopProfile,
  initialUsers,
} from "@/lib/mock-data";
import { createId, delay } from "@/lib/utils";

export type ToastTone = "success" | "error" | "warning" | "info";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface BillnivoContextValue {
  users: BillnivoUser[];
  shop: ShopProfile;
  loading: boolean;
  toasts: ToastMessage[];
  addToast: (
    title: string,
    tone?: ToastTone,
    description?: string
  ) => void;
  removeToast: (id: string) => void;
  addUser: (values: UserFormValues) => Promise<BillnivoUser>;
  updateUser: (
    id: string,
    values: UserFormValues
  ) => Promise<BillnivoUser>;
  deleteUser: (id: string) => Promise<void>;
  toggleUserStatus: (id: string) => Promise<void>;
  resetPassword: (id: string) => Promise<void>;
  updateShop: (values: ShopProfile) => Promise<void>;
  getUser: (id: string) => BillnivoUser | undefined;
}

const BillnivoContext =
  createContext<BillnivoContextValue | undefined>(undefined);

const USERS_KEY = "billnivo-users";
const SHOP_KEY = "billnivo-shop";

export function BillnivoProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [users, setUsers] =
    useState<BillnivoUser[]>(initialUsers);
  const [shop, setShop] =
    useState<ShopProfile>(initialShopProfile);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      const storedUsers = localStorage.getItem(USERS_KEY);
      const storedShop = localStorage.getItem(SHOP_KEY);

      if (storedUsers) {
        setUsers(JSON.parse(storedUsers));
      }

      if (storedShop) {
        setShop(JSON.parse(storedShop));
      }
    } catch {
      // Invalid localStorage should not prevent the UI from loading.
    } finally {
      window.setTimeout(() => setLoading(false), 450);
    }
  }, []);

  useEffect(() => {
    if (!loading) {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }
  }, [users, loading]);

  useEffect(() => {
    if (!loading) {
      localStorage.setItem(SHOP_KEY, JSON.stringify(shop));
    }
  }, [shop, loading]);

  const addToast = useCallback(
    (
      title: string,
      tone: ToastTone = "success",
      description?: string
    ) => {
      const id = crypto.randomUUID();

      setToasts((current) => [
        ...current,
        { id, title, description, tone },
      ]);

      window.setTimeout(() => {
        setToasts((current) =>
          current.filter((toast) => toast.id !== id)
        );
      }, 3800);
    },
    []
  );

  const removeToast = useCallback((id: string) => {
    setToasts((current) =>
      current.filter((toast) => toast.id !== id)
    );
  }, []);

  const throwMockServerError = (email: string) => {
    if (email.toLowerCase().endsWith("@error.test")) {
      throw new Error(
        "Unable to save user. Please try again."
      );
    }
  };

  const addUser = async (values: UserFormValues) => {
    await delay();
    throwMockServerError(values.email);

    const duplicate = users.some(
      (user) =>
        user.email.toLowerCase() ===
        values.email.toLowerCase()
    );

    if (duplicate) {
      throw new Error("A user with this email already exists.");
    }

    const user: BillnivoUser = {
      id: createId(),
      ...values,
      lastLogin: "Never",
    };

    setUsers((current) => [user, ...current]);
    addToast("User added successfully");

    return user;
  };

  const updateUser = async (
    id: string,
    values: UserFormValues
  ) => {
    await delay();
    throwMockServerError(values.email);

    const duplicate = users.some(
      (user) =>
        user.id !== id &&
        user.email.toLowerCase() ===
          values.email.toLowerCase()
    );

    if (duplicate) {
      throw new Error("A user with this email already exists.");
    }

    const existing = users.find((user) => user.id === id);

    if (!existing) {
      throw new Error("User could not be found.");
    }

    const updated: BillnivoUser = {
      ...existing,
      ...values,
    };

    setUsers((current) =>
      current.map((user) =>
        user.id === id ? updated : user
      )
    );

    addToast("User updated successfully");
    return updated;
  };

  const deleteUser = async (id: string) => {
    await delay(500);

    const user = users.find((item) => item.id === id);

    if (user?.role === "Owner") {
      throw new Error("The owner account cannot be deleted.");
    }

    setUsers((current) =>
      current.filter((user) => user.id !== id)
    );

    addToast("User deleted successfully");
  };

  const toggleUserStatus = async (id: string) => {
    await delay(350);

    setUsers((current) =>
      current.map((user) =>
        user.id === id
          ? {
              ...user,
              status:
                user.status === "Active"
                  ? "Inactive"
                  : "Active",
            }
          : user
      )
    );

    addToast("User status updated successfully");
  };

  const resetPassword = async (id: string) => {
    await delay(500);

    const user = users.find((item) => item.id === id);

    if (!user) {
      throw new Error("User could not be found.");
    }

    addToast(
      "Password reset link created",
      "success",
      `Mock reset instructions created for ${user.email}.`
    );
  };

  const updateShop = async (values: ShopProfile) => {
    await delay();

    if (
      values.email.toLowerCase().endsWith("@error.test")
    ) {
      throw new Error(
        "Unable to save shop details. Please try again."
      );
    }

    setShop(values);
    addToast("Shop details updated successfully");
  };

  const getUser = useCallback(
    (id: string) => users.find((user) => user.id === id),
    [users]
  );

  const value = useMemo(
    () => ({
      users,
      shop,
      loading,
      toasts,
      addToast,
      removeToast,
      addUser,
      updateUser,
      deleteUser,
      toggleUserStatus,
      resetPassword,
      updateShop,
      getUser,
    }),
    [
      users,
      shop,
      loading,
      toasts,
      addToast,
      removeToast,
      getUser,
    ]
  );

  return (
    <BillnivoContext.Provider value={value}>
      {children}
    </BillnivoContext.Provider>
  );
}

export function useBillnivo() {
  const context = useContext(BillnivoContext);

  if (!context) {
    throw new Error(
      "useBillnivo must be used inside BillnivoProvider."
    );
  }

  return context;
}
