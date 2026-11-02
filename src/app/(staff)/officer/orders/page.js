import React from "react";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { redirect } from "next/navigation";
import { getTaskOrders, getDepartmentsAndDivisionsForOrder } from "@/app/actions/taskOrderActions";
import TaskOrdersClient from "./TaskOrdersClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Task Orders & Delegasi | SRE Officer Portal",
  description: "Sistem permintaan dan penugasan kerja antar departemen dan divisi SRE UPN Veteran Jawa Timur.",
};

export default async function TaskOrdersPage() {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/login");
  }

  const [ordersRes, deptRes] = await Promise.all([
    getTaskOrders(),
    getDepartmentsAndDivisionsForOrder(),
  ]);

  const orders = ordersRes.success ? ordersRes.data.orders : [];
  const currentUser = ordersRes.success ? ordersRes.data.currentUser : session.user;
  const departments = deptRes.success ? deptRes.data.departments : [];
  const staffUsers = deptRes.success ? deptRes.data.staffUsers : [];
  const supervisors = deptRes.success ? deptRes.data.supervisors : [];

  return (
    <TaskOrdersClient 
      initialOrders={orders}
      currentUser={currentUser}
      departments={departments}
      staffUsers={staffUsers}
      supervisors={supervisors}
    />
  );
}

