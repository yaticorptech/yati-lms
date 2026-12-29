// swift-tools-version: 5.9
import PackageDescription

// Swift Package for the Capacitor app (ios/App uses Swift Package Manager, not CocoaPods).
// The package and product names must be what Capacitor's CLI derives from the npm name
// (@yaticorp/apple-signin → YaticorpAppleSignin): it writes both into CapApp-SPM.
let package = Package(
    name: "YaticorpAppleSignin",
    platforms: [.iOS(.v15)],
    products: [
        .library(
            name: "YaticorpAppleSignin",
            targets: ["AppleSignInPlugin"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", from: "8.0.0")
    ],
    targets: [
        .target(
            name: "AppleSignInPlugin",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "Cordova", package: "capacitor-swift-pm")
            ],
            path: "ios/Sources/AppleSignInPlugin")
    ]
)
