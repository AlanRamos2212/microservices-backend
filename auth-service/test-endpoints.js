// Test script - usa el fetch nativo de Node.js 22 (sin dependencias)
const API_URL = 'http://localhost:3000/api';

async function test(name, url, body) {
  console.log(`\n📋 Test: ${name}`);
  try {
    const res = await fetch(`${API_URL}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    const icon = res.status < 300 ? '✅' : '❌';
    console.log(`${icon} Status: ${res.status}`);
    console.log('   Response:', JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('🔴 Error de red:', e.message);
  }
}

async function runTests() {
  console.log('=== 🚀 Iniciando Tests del Backend ===');

  // Test 1: Registro fallido - faltan campos obligatorios
  await test(
    '1. Registro Fallido (faltan campos)',
    '/register',
    { email: 'test@example.com' }
  );

  // Test 2: Registro fallido - email inválido
  await test(
    '2. Registro Fallido (email inválido)',
    '/register',
    { email: 'esto-no-es-email', password: 'pass123', nombre_completo: 'Test User' }
  );

  // Test 3: Registro fallido - password demasiado corto
  await test(
    '3. Registro Fallido (password corto)',
    '/register',
    { email: 'correcto@email.com', password: '123', nombre_completo: 'Test User' }
  );

  // Test 4: Login fallido - falta password
  await test(
    '4. Login Fallido (falta password)',
    '/login',
    { email: 'alguien@email.com' }
  );

  console.log('\n=== ✅ Tests de Validación completados ===');
}

runTests();
