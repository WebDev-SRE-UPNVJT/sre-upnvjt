"use server";

import { db } from "@/lib/db";
import { user, role } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/authOptions";
import { hasAccess } from "@/lib/permissions";

/**
 * Helper to authenticate and retrieve session for server actions
 */
async function getAuthenticatedUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    return { session: null, error: "Unauthorized: Silakan masuk ke akun Anda terlebih dahulu." };
  }
  return { session, error: null };
}

export async function getUsers() {
  try {
    const { session, error: authError } = await getAuthenticatedUser();
    if (authError) {
      return { success: false, error: authError };
    }

    if (!hasAccess(session.user, "users", "read")) {
      return { success: false, error: "Akses ditolak: Anda tidak memiliki izin untuk melihat daftar pengguna." };
    }

    const users = await db.query.user.findMany({
      with: {
        role: true,
        department: true,
        division: true
      },
      orderBy: [desc(user.createdAt)]
    });
    return { success: true, data: users };
  } catch (error) {
    console.error("[userActions] getUsers error:", error);
    return { success: false, error: "Failed to fetch users" };
  }
}

export async function createUser(data) {
  try {
    const { session, error: authError } = await getAuthenticatedUser();
    if (authError) {
      return { success: false, error: authError };
    }

    if (!hasAccess(session.user, "users", "create")) {
      return { success: false, error: "Akses ditolak: Anda tidak memiliki izin untuk membuat pengguna baru." };
    }

    const { name, email, password, npm, positionName, isActive, roleId, departmentId, divisionId } = data;

    if (!name || !email || !password || !roleId) {
      return { success: false, error: "Nama, email, password, dan role wajib diisi." };
    }

    const targetRoleId = parseInt(roleId);
    if (isNaN(targetRoleId)) {
      return { success: false, error: "Role yang dipilih tidak valid." };
    }

    // Role verification & privilege escalation prevention
    const targetRole = await db.query.role.findFirst({ where: eq(role.id, targetRoleId) });
    if (!targetRole) {
      return { success: false, error: "Role yang dipilih tidak ditemukan." };
    }

    // Only SUPER_ADMIN can create a SUPER_ADMIN account
    if (targetRole.name === "SUPER_ADMIN" && session.user.roleName !== "SUPER_ADMIN") {
      return { success: false, error: "Akses ditolak: Hanya SUPER_ADMIN yang dapat menetapkan role SUPER_ADMIN." };
    }
    
    // Check duplicate email
    const existingEmail = await db.query.user.findFirst({ where: eq(user.email, email.trim().toLowerCase()) });
    if (existingEmail) return { success: false, error: "Email sudah digunakan oleh pengguna lain." };

    // Check duplicate NPM
    if (npm && npm.trim() !== "") {
      const existingNpm = await db.query.user.findFirst({ where: eq(user.npm, npm.trim()) });
      if (existingNpm) return { success: false, error: "NPM sudah terdaftar pada akun pengguna lain." };
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await db.insert(user).values({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password: hashedPassword,
      npm: npm?.trim() || null,
      positionName: positionName?.trim() || null,
      isActive: isActive === "true" || isActive === true,
      mustChangePassword: data.mustChangePassword !== undefined ? (data.mustChangePassword === "true" || data.mustChangePassword === true) : true,
      roleId: targetRoleId,
      departmentId: departmentId ? parseInt(departmentId) : null,
      divisionId: divisionId ? parseInt(divisionId) : null,
    }).returning({ id: user.id });

    revalidatePath("/users");
    return { success: true, data: { id: result.id, name, email } };
  } catch (error) {
    if (error.code === '23505' || error.message?.includes('unique') || error.message?.includes('duplicate')) {
      if (error.message?.includes('email')) return { success: false, error: "Email sudah digunakan oleh pengguna lain." };
      if (error.message?.includes('npm')) return { success: false, error: "NPM sudah terdaftar pada akun pengguna lain." };
      return { success: false, error: "Data email atau NPM sudah terdaftar di sistem." };
    }
    console.error("[userActions] createUser error:", error);
    return { success: false, error: "Gagal menambahkan pengguna. Silakan periksa kembali isian formulir." };
  }
}

export async function updateUser(id, data) {
  try {
    const { session, error: authError } = await getAuthenticatedUser();
    if (authError) {
      return { success: false, error: authError };
    }

    const targetId = parseInt(id);
    if (isNaN(targetId)) {
      return { success: false, error: "ID Pengguna tidak valid." };
    }

    if (!hasAccess(session.user, "users", "update")) {
      return { success: false, error: "Akses ditolak: Anda tidak memiliki izin untuk mengubah data pengguna." };
    }

    // Fetch existing user to verify permissions on target
    const existingUser = await db.query.user.findFirst({
      where: eq(user.id, targetId),
      with: { role: true },
    });
    if (!existingUser) {
      return { success: false, error: "Pengguna tidak ditemukan." };
    }

    // If the target user is SUPER_ADMIN, only a SUPER_ADMIN can edit them
    if (existingUser.role?.name === "SUPER_ADMIN" && session.user.roleName !== "SUPER_ADMIN") {
      return { success: false, error: "Akses ditolak: Hanya SUPER_ADMIN yang dapat mengubah akun SUPER_ADMIN." };
    }

    const { name, email, password, npm, positionName, isActive, roleId, departmentId, divisionId } = data;

    // Privilege escalation prevention on role changes
    let newRoleId = undefined;
    if (roleId !== undefined && roleId !== null && roleId !== "") {
      newRoleId = parseInt(roleId);
      if (isNaN(newRoleId)) {
        return { success: false, error: "Role ID tidak valid." };
      }
      
      const targetRole = await db.query.role.findFirst({ where: eq(role.id, newRoleId) });
      if (!targetRole) {
        return { success: false, error: "Role yang dipilih tidak ditemukan." };
      }

      // Only SUPER_ADMIN can promote to SUPER_ADMIN
      if (targetRole.name === "SUPER_ADMIN" && session.user.roleName !== "SUPER_ADMIN") {
        return { success: false, error: "Akses ditolak: Hanya SUPER_ADMIN yang dapat menetapkan role SUPER_ADMIN." };
      }

      // Prevent demoting the last active SUPER_ADMIN
      if (existingUser.role?.name === "SUPER_ADMIN" && targetRole.name !== "SUPER_ADMIN") {
        const superAdminUsers = await db.query.user.findMany({
          where: eq(user.roleId, existingUser.roleId),
          columns: { id: true, isActive: true },
        });
        const activeSuperAdmins = superAdminUsers.filter((u) => u.isActive);
        if (activeSuperAdmins.length <= 1 && activeSuperAdmins.some((u) => u.id === targetId)) {
          return { success: false, error: "Tidak dapat mengubah role SUPER_ADMIN terakhir yang aktif." };
        }
      }
    }

    // Prevent deactivating the last active SUPER_ADMIN
    if (existingUser.role?.name === "SUPER_ADMIN" && (isActive === false || isActive === "false")) {
      const superAdminUsers = await db.query.user.findMany({
        where: eq(user.roleId, existingUser.roleId),
        columns: { id: true, isActive: true },
      });
      const activeSuperAdmins = superAdminUsers.filter((u) => u.isActive);
      if (activeSuperAdmins.length <= 1 && activeSuperAdmins.some((u) => u.id === targetId)) {
        return { success: false, error: "Tidak dapat menonaktifkan SUPER_ADMIN terakhir yang aktif." };
      }
    }

    // Check duplicate email for another user
    if (email) {
      const normalizedEmail = email.trim().toLowerCase();
      const existingEmail = await db.query.user.findFirst({ 
        where: (u, { and, eq, ne }) => and(eq(u.email, normalizedEmail), ne(u.id, targetId)) 
      });
      if (existingEmail) return { success: false, error: "Email sudah digunakan oleh pengguna lain." };
    }

    // Check duplicate NPM for another user
    if (npm && npm.trim() !== "") {
      const existingNpm = await db.query.user.findFirst({ 
        where: (u, { and, eq, ne }) => and(eq(u.npm, npm.trim()), ne(u.id, targetId)) 
      });
      if (existingNpm) return { success: false, error: "NPM sudah terdaftar pada akun pengguna lain." };
    }

    const updateData = {
      name: name?.trim(),
      email: email?.trim().toLowerCase(),
      npm: npm?.trim() || null,
      positionName: positionName?.trim() || null,
      isActive: isActive === "true" || isActive === true,
      departmentId: departmentId ? parseInt(departmentId) : null,
      divisionId: divisionId ? parseInt(divisionId) : null,
    };

    if (newRoleId !== undefined) {
      updateData.roleId = newRoleId;
    }

    if (data.mustChangePassword !== undefined) {
      updateData.mustChangePassword = data.mustChangePassword === "true" || data.mustChangePassword === true;
    }

    if (password && password.trim() !== "") {
      updateData.password = await bcrypt.hash(password, 10);
      if (data.mustChangePassword === undefined) {
        updateData.mustChangePassword = true;
      }
    }

    await db.update(user).set(updateData).where(eq(user.id, targetId));
    revalidatePath("/users");
    return { success: true, data: { id: targetId, name: updateData.name, email: updateData.email } };
  } catch (error) {
    if (error.code === '23505' || error.message?.includes('unique') || error.message?.includes('duplicate')) {
      if (error.message?.includes('email')) return { success: false, error: "Email sudah digunakan oleh pengguna lain." };
      if (error.message?.includes('npm')) return { success: false, error: "NPM sudah terdaftar pada akun pengguna lain." };
      return { success: false, error: "Data email atau NPM sudah terdaftar di sistem." };
    }
    console.error("[userActions] updateUser error:", error);
    return { success: false, error: "Gagal memperbarui data pengguna. Silakan periksa kembali isian formulir." };
  }
}

export async function deleteUser(id) {
  try {
    const { session, error: authError } = await getAuthenticatedUser();
    if (authError) {
      return { success: false, error: authError };
    }

    if (!hasAccess(session.user, "users", "delete")) {
      return { success: false, error: "Akses ditolak: Anda tidak memiliki izin untuk menghapus pengguna." };
    }

    const targetId = parseInt(id);
    if (isNaN(targetId)) {
      return { success: false, error: "ID Pengguna tidak valid." };
    }

    // Prevent deleting self
    if (Number(session.user.id) === targetId) {
      return { success: false, error: "Tidak dapat menghapus akun Anda sendiri." };
    }

    const existing = await db.query.user.findFirst({
      where: eq(user.id, targetId),
      with: { role: true },
    });
    if (!existing) {
      return { success: false, error: "Pengguna tidak ditemukan." };
    }

    // If target is SUPER_ADMIN
    if (existing.role?.name === "SUPER_ADMIN") {
      if (session.user.roleName !== "SUPER_ADMIN") {
        return { success: false, error: "Akses ditolak: Akun SUPER_ADMIN hanya dapat dihapus oleh sesama SUPER_ADMIN." };
      }

      // Ensure last SUPER_ADMIN cannot be deleted
      const superAdminUsers = await db.query.user.findMany({
        where: eq(user.roleId, existing.roleId),
        columns: { id: true },
      });
      if (superAdminUsers.length <= 1) {
        return { success: false, error: "Tidak dapat menghapus SUPER_ADMIN terakhir di sistem." };
      }
    }

    if (existing.profilePictureUrl) {
      try {
        const { deleteFromR2 } = await import("@/lib/r2");
        await deleteFromR2(existing.profilePictureUrl);
      } catch (r2Err) {
        console.warn("Failed to delete user profile picture from R2:", r2Err);
      }
    }

    await db.delete(user).where(eq(user.id, targetId));
    revalidatePath("/users");
    return { success: true };
  } catch (error) {
    console.error("[userActions] deleteUser error:", error);
    return { success: false, error: error.message || "Gagal menghapus pengguna." };
  }
}

// Bulk import users from Excel data
export async function importUsers(rows) {
  try {
    const { session, error: authError } = await getAuthenticatedUser();
    if (authError) {
      return { success: false, error: authError };
    }

    if (!hasAccess(session.user, "users", "create")) {
      return { success: false, error: "Akses ditolak: Anda tidak memiliki izin untuk mengimpor pengguna." };
    }

    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      return { success: false, error: "Tidak ada baris data pengguna yang valid untuk diimpor." };
    }

    // Fetch existing lookup reference data
    const allRoles = await db.query.role.findMany();
    const allDepartments = await db.query.department.findMany();
    const allDivisions = await db.query.division.findMany();
    const existingUsers = await db.query.user.findMany({
      columns: { id: true, email: true, npm: true },
    });

    const existingEmails = new Set(existingUsers.map((u) => u.email.toLowerCase().trim()));
    const existingNpms = new Set(existingUsers.filter((u) => u.npm).map((u) => u.npm.trim()));

    // Role lookup maps
    const roleMap = new Map();
    allRoles.forEach((r) => {
      roleMap.set(r.name.toLowerCase().trim(), r.id);
      roleMap.set(r.name.toLowerCase().replace(/_/g, " ").trim(), r.id);
      roleMap.set(String(r.id), r.id);
    });

    const nonSuperAdminRole = allRoles.find((r) => r.name.toLowerCase() === "member") || 
      allRoles.find((r) => r.name !== "SUPER_ADMIN") || 
      allRoles[0];
    const defaultRoleId = nonSuperAdminRole?.id || 1;

    // Department lookup maps
    const deptMap = new Map();
    allDepartments.forEach((d) => {
      deptMap.set(d.name.toLowerCase().trim(), d.id);
      deptMap.set(d.code?.toLowerCase().trim(), d.id);
      deptMap.set(String(d.id), d.id);
    });

    // Division lookup maps
    const divMap = new Map();
    allDivisions.forEach((d) => {
      divMap.set(`${d.departmentId}_${d.name.toLowerCase().trim()}`, d.id);
      divMap.set(d.name.toLowerCase().trim(), d.id);
      divMap.set(String(d.id), d.id);
    });

    const results = {
      total: rows.length,
      imported: 0,
      skipped: 0,
      errors: [],
    };

    const usersToInsert = [];
    const seenEmailsInBatch = new Set();
    const seenNpmsInBatch = new Set();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      const name = row.name?.toString()?.trim();
      const email = row.email?.toString()?.toLowerCase()?.trim();
      const rawPassword = row.password?.toString()?.trim() || "SRE12345!";
      const npm = row.npm ? row.npm.toString().trim() : null;
      const positionName = row.positionName?.toString()?.trim() || row.position?.toString()?.trim() || null;
      
      const rawIsActive = row.isActive !== undefined ? row.isActive : (row.status !== undefined ? row.status : true);
      let isActive = true;
      if (typeof rawIsActive === "boolean") {
        isActive = rawIsActive;
      } else if (rawIsActive) {
        const strVal = String(rawIsActive).toLowerCase().trim();
        isActive = strVal !== "false" && strVal !== "nonaktif" && strVal !== "inactive" && strVal !== "0";
      }

      if (!name) {
        results.skipped++;
        results.errors.push(`Baris ${rowNum}: Nama lengkap tidak boleh kosong`);
        continue;
      }

      if (!email || !email.includes("@")) {
        results.skipped++;
        results.errors.push(`Baris ${rowNum} (${name}): Format email tidak valid`);
        continue;
      }

      if (existingEmails.has(email) || seenEmailsInBatch.has(email)) {
        results.skipped++;
        results.errors.push(`Baris ${rowNum} (${email}): Email sudah terdaftar di database`);
        continue;
      }

      if (npm && (existingNpms.has(npm) || seenNpmsInBatch.has(npm))) {
        results.skipped++;
        results.errors.push(`Baris ${rowNum} (NPM ${npm}): NPM sudah terdaftar di database`);
        continue;
      }

      // Resolve role
      let roleId = defaultRoleId;
      const rawRole = row.role?.toString()?.toLowerCase()?.trim() || row.roleName?.toString()?.toLowerCase()?.trim();
      if (rawRole && roleMap.has(rawRole)) {
        const resolvedRoleId = roleMap.get(rawRole);
        const matchedRole = allRoles.find((r) => r.id === resolvedRoleId);

        // Security check: Only SUPER_ADMIN can assign SUPER_ADMIN role via import
        if (matchedRole?.name === "SUPER_ADMIN" && session.user.roleName !== "SUPER_ADMIN") {
          results.skipped++;
          results.errors.push(`Baris ${rowNum} (${email}): Akses ditolak: Hanya SUPER_ADMIN yang dapat menetapkan role SUPER_ADMIN`);
          continue;
        }

        roleId = resolvedRoleId;
      }

      // Resolve department
      let departmentId = null;
      const rawDept = row.department?.toString()?.toLowerCase()?.trim() || row.departmentName?.toString()?.toLowerCase()?.trim();
      if (rawDept && deptMap.has(rawDept)) {
        departmentId = deptMap.get(rawDept);
      }

      // Resolve division
      let divisionId = null;
      const rawDiv = row.division?.toString()?.toLowerCase()?.trim() || row.divisionName?.toString()?.toLowerCase()?.trim();
      if (rawDiv) {
        if (departmentId && divMap.has(`${departmentId}_${rawDiv}`)) {
          divisionId = divMap.get(`${departmentId}_${rawDiv}`);
        } else if (divMap.has(rawDiv)) {
          divisionId = divMap.get(rawDiv);
        }
      }

      const hashedPassword = await bcrypt.hash(rawPassword, 10);

      seenEmailsInBatch.add(email);
      if (npm) seenNpmsInBatch.add(npm);

      usersToInsert.push({
        name,
        email,
        password: hashedPassword,
        npm: npm || null,
        positionName: positionName || null,
        isActive,
        mustChangePassword: true,
        roleId,
        departmentId,
        divisionId,
      });
    }

    if (usersToInsert.length > 0) {
      const chunkSize = 50;
      for (let i = 0; i < usersToInsert.length; i += chunkSize) {
        const chunk = usersToInsert.slice(i, i + chunkSize);
        await db.insert(user).values(chunk);
      }
      results.imported = usersToInsert.length;
    }

    revalidatePath("/users");
    return { success: true, data: results };
  } catch (err) {
    console.error("[userActions] importUsers error:", err);
    return { success: false, error: err.message || "Gagal mengimpor data pengguna" };
  }
}
