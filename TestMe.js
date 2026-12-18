const $ = id => document.getElementById(id);

const fields = ["title", "subject", "category", "due", "priority"];

let tasks = [];
let currentUser = null;   // Firebase user who is logged in
let username = "";
let registerMode = false;
let editing = -1;
let filter = "all";

// ==================================
// NEW: FIREBASE SETUP (online database)
// ==================================

let auth = null;
let db = null;

try {
    if (firebaseConfig.apiKey === "PASTE_HERE") throw new Error("No config");
    firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();          // Firebase Authentication (accounts)
    db = firebase.firestore();       // Cloud Firestore (tasks)
} catch (err) {
    $("authMessage").textContent =
        "Firebase is not set up yet. Paste your settings into firebase-config.js.";
}

// Firebase logs in with an email, so each username becomes a made-up email
const toEmail = user => user + "@taskmate.example.com";

// Each student's tasks are saved in Firestore: users/{uid}
const userDoc = () => db.collection("users").doc(currentUser.uid);

// Check overdue tasks
const isOverdue = t =>
    !t.done && new Date(t.due + "T23:59:59") < new Date();

// Save student tasks to Firebase
async function save() {
    showTasks();

    if (!currentUser) return;

    try {
        await userDoc().set({ username, tasks });
    } catch {
        alert("Unable to save tasks. Check your internet connection.");
    }
}

// Reset task form
function resetForm() {
    editing = -1;
    $("taskForm").reset();
    $("saveBtn").textContent = "Add Task";
}

// Add or Update Task
$("taskForm").onsubmit = e => {
    e.preventDefault();

    if (!currentUser) return;

    const task = {
        done: editing >= 0 && tasks[editing].done
    };

    fields.forEach(f => task[f] = $(f).value.trim());

    if (!task.title || !task.subject)
        return $("title").focus();

    if (editing < 0) tasks.push(task);
    else tasks[editing] = task;

    resetForm();
    save();
};

// Task Filter Titles
const titles = {
    all: "My Tasks",
    pending: "Pending Tasks",
    completed: "Completed Tasks",
    overdue: "Overdue Tasks"
};

// Sidebar Navigation
document.querySelectorAll("aside button[data-filter]")
    .forEach(btn => btn.onclick = () => {

        showTasks(btn.dataset.filter);

        $("tasksSection").scrollIntoView({
            behavior: "smooth"
        });
    });

// Display Tasks
function showTasks(status = filter) {

    filter = status;
    $("listTitle").textContent = titles[filter];

    document.querySelectorAll("aside button[data-filter]")
        .forEach(btn => btn.classList.toggle(
            "active", btn.dataset.filter === filter
        ));

    const query = $("search").value.toLowerCase();

    $("taskList").innerHTML = "";

    tasks.forEach((t, i) => {

        if (filter === "pending" && t.done ||
            filter === "completed" && !t.done ||
            filter === "overdue" && !isOverdue(t) ||
            !(t.title + " " + t.subject)
                .toLowerCase().includes(query)) return;

        const div = document.createElement("div");

        div.className = "task" +
            (t.done ? " done" : "") +
            (isOverdue(t) ? " overdue" : "");

        div.innerHTML = `
            <h3></h3>
            <p></p>

            <button class="complete"
                onclick="completeTask(${i})">
                ${t.done ? "Undo" : "Complete"}
            </button>

            <button onclick="editTask(${i})">
                Edit
            </button>

            <button class="delete"
                onclick="deleteTask(${i}, this)">Delete</button>
        `;

        div.querySelector("h3").textContent = t.title;

        div.querySelector("p").textContent =
            `${t.subject} | ${t.category} | Due: ${t.due} | ${t.priority} priority`;

        $("taskList").appendChild(div);
    });

    if (!$("taskList").children.length)
        $("taskList").innerHTML = "<p>No tasks found.</p>";

    $("total").textContent = tasks.length;

    $("pending").textContent =
        tasks.filter(t => !t.done).length;

    $("completed").textContent =
        tasks.filter(t => t.done).length;

    $("overdue").textContent =
        tasks.filter(isOverdue).length;
}

// Complete Task
function completeTask(i) {
    tasks[i].done = !tasks[i].done;
    save();
}

// Delete Task
function deleteTask(i, btn) {

    if (btn.textContent !== "Sure?")
        return btn.textContent = "Sure?";

    tasks.splice(i, 1);
    resetForm();
    save();
}

// Edit Task
function editTask(i) {

    editing = i;

    fields.forEach(f => $(f).value = tasks[i][f]);

    $("saveBtn").textContent = "Update Task";
    $("title").focus();
}


// ==================================
// LOGIN AND REGISTRATION (Firebase Authentication)
// ==================================

// Switch between Login and Register
function setMode(register) {

    registerMode = register;

    $("authTitle").textContent =
        register ? "Register" : "Login";

    $("authBtn").textContent =
        register ? "Register" : "Login";

    $("switchAuth").textContent = register
        ? "Already have an account? Login"
        : "Don't have an account? Register";

    $("password").value = "";

    $("password").autocomplete = register
        ? "new-password" : "current-password";

    $("authMessage").textContent = "";
}

$("switchAuth").onclick = () => {
    setMode(!registerMode);
};

// Turn Firebase error codes into simple messages
function errorMessage(code) {
    switch (code) {
        case "auth/email-already-in-use":
            return "Username already exists.";
        case "auth/invalid-credential":
        case "auth/invalid-login-credentials":
        case "auth/wrong-password":
        case "auth/user-not-found":
            return "Incorrect username or password.";
        case "auth/weak-password":
            return "Use at least 6 characters.";
        case "auth/network-request-failed":
            return "No internet connection. Please try again.";
        case "auth/too-many-requests":
            return "Too many attempts. Please wait and try again.";
        case "auth/operation-not-allowed":
            return "Turn on Email/Password sign-in in the Firebase console.";
        default:
            return "Something went wrong (" + code + ").";
    }
}

// Register or Login
$("authForm").onsubmit = async e => {

    e.preventDefault();

    if (!auth) {
        $("authMessage").textContent =
            "Firebase is not set up yet. Paste your settings into firebase-config.js.";
        return;
    }

    const user = $("username").value.trim().toLowerCase();
    const pass = $("password").value;

    if (!/^[a-z0-9_]{3,30}$/.test(user)) {
        $("authMessage").textContent =
            "Use 3-30 letters, numbers or underscores.";
        return;
    }

    if (pass.length < 6) {
        $("authMessage").textContent =
            "Use at least 6 characters.";
        return;
    }

    $("authBtn").disabled = true;
    $("switchAuth").disabled = true;
    $("authMessage").textContent = "Please wait...";

    try {

        if (registerMode) {
            // Registration: create the account in Firebase
            await auth.createUserWithEmailAndPassword(toEmail(user), pass);
            // Firebase logs the new student in automatically
        } else {
            // Login: check the username and password with Firebase
            await auth.signInWithEmailAndPassword(toEmail(user), pass);
        }

        $("authMessage").textContent = "";

    } catch (err) {

        $("authMessage").textContent = errorMessage(err.code);

    } finally {

        $("authBtn").disabled = false;
        $("switchAuth").disabled = false;
    }
};

// Open Student Dashboard and load tasks from Firebase
async function openDashboard(user) {

    currentUser = user;
    username = user.email.split("@")[0];
    tasks = [];

    $("authPage").hidden = true;
    $("sidebar").hidden = false;
    $("dashboard").hidden = false;

    $("studentName").textContent = "Welcome, " + username;
    $("search").value = "";
    $("authForm").reset();
    resetForm();

    showTasks("all");
    $("taskList").innerHTML = "<p>Loading tasks...</p>";

    try {
        const snap = await userDoc().get();
        const data = snap.data();

        if (currentUser !== user) return;   // logged out while loading

        if (data && Array.isArray(data.tasks)) tasks = data.tasks;
        showTasks("all");

    } catch {
        $("taskList").innerHTML =
            "<p>Couldn't load tasks. Check your internet connection.</p>";
    }
}

// Show the Login page
function showLogin() {

    currentUser = null;
    username = "";
    tasks = [];

    resetForm();

    $("taskList").replaceChildren();
    $("studentName").textContent = "";

    $("sidebar").hidden = true;
    $("dashboard").hidden = true;
    $("authPage").hidden = false;

    $("authForm").reset();
    setMode(false);
}

// Logout
$("logoutBtn").onclick = () => {
    if (auth) auth.signOut();
};

// Firebase remembers who is logged in, even after refresh or closing the browser
if (auth) {
    auth.onAuthStateChanged(user => {
        if (user) openDashboard(user);
        else showLogin();
    });
}
