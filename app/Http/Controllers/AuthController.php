<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\View\View;

class AuthController extends Controller
{
    public const ADMIN_USERNAME = 'krishna';

    public function showLogin(): View
    {
        return view('auth.login');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $inputUsername = strtolower(trim($credentials['username']));

        if ($inputUsername !== strtolower(self::ADMIN_USERNAME)) {
            return back()->withErrors([
                'username' => 'Invalid Admin ID. Access is restricted to the authorized administrator.',
            ])->onlyInput('username');
        }

        $admin = User::whereRaw('LOWER(username) = ?', [$inputUsername])
            ->orWhere('email', 'krishna@drishti.test')
            ->first();

        if (! $admin || ! Hash::check($credentials['password'], $admin->password)) {
            return back()->withErrors([
                'password' => 'Incorrect admin password. Please try again.',
            ])->onlyInput('username');
        }

        Auth::login($admin, false);
        $request->session()->regenerate();

        return redirect()->intended(route('dashboard'))
            ->with('success', 'Welcome back to Drishti, ' . $admin->name . '. Admin Workspace unlocked.');
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('login')
            ->with('success', 'You have been signed out. Please sign in to continue.');
    }
}
