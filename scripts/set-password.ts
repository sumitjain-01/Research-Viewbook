/**
 * Usage: npx tsx scripts/set-password.ts <email> <password>
 * Sets the password for an existing user so they can log in.
 */
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const [, , email, password] = process.argv;
  if (!email || !password) {
    console.error('Usage: npx tsx scripts/set-password.ts <email> <password>');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No user found with email: ${email}`);
    const all = await prisma.user.findMany({ select: { email: true, name: true, role: true } });
    console.log('Existing users:', all);
    process.exit(1);
  }

  const hash = await bcrypt.hash(password, 12);
  await prisma.user.update({ where: { email }, data: { passwordHash: hash } });
  console.log(`✓ Password set for ${user.name} (${email}). Role: ${user.role}`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
